// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { hexlify, id as keccakText, randomBytes } from "ethers";

import { createRealIssuerService } from "./issuer_service.js";
import { runIssuerServiceContractTests } from "./issuer_service.shared.js";
import IssuerApp from "../../pages/issuer/IssuerApp.jsx";
import {
  createTestWallet,
  deployRegistry,
  directCall,
  encodeCall,
  nodeAvailable,
  rpc,
  testAccounts
} from "../../test/hardhat_wallet.js";

/*
  Real adapter against a real CredentialRegistry on the local Hardhat node.
  Requires: `npx hardhat node` running and `npx hardhat compile` done.
  Without a node these tests are reported as skipped, never as passed.
*/

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
afterEach(cleanup);

// jsdom lacks File.arrayBuffer(), which browsers provide (test-only shim).
if (typeof File.prototype.arrayBuffer !== "function") {
  File.prototype.arrayBuffer = function arrayBuffer() {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}

const HASH = keccakText("real-suite:seed-pdf");

// Awaits a promise but gives up after `ms`, naming the step, so a test that
// pauses mining always reaches its cleanup.
function within_(promise, ms, step) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out: ${step}`)), ms))
  ]);
}
const newId = () => hexlify(randomBytes(32));
const describeChain = describe.skipIf(!nodeAvailable);

// Fresh registry: owner, two authorized issuers, one removed issuer, and two
// seed credentials (one from the issuer that is later removed).
async function freshRegistry({ connectAs = "owner", connected = true } = {}) {
  const a = await testAccounts();
  const address = await deployRegistry(a.owner);

  await directCall(address, a.owner, "addIssuer", [a.issuer]);
  await directCall(address, a.owner, "addIssuer", [a.otherIssuer]);
  await directCall(address, a.owner, "addIssuer", [a.removed]);
  await directCall(address, a.removed, "issueCredential", [newId(), a.student, HASH, "Seed from removed issuer"]);
  await directCall(address, a.otherIssuer, "issueCredential", [newId(), a.student, HASH, "Seed from other issuer"]);
  await directCall(address, a.owner, "removeIssuer", [a.removed]);

  const wallet = createTestWallet({ account: a[connectAs], connected });
  const service = createRealIssuerService({ ethereum: wallet, address, pollingInterval: 100 });
  if (connected) await service.getSession();

  return {
    service,
    wallet,
    address,
    addresses: a,
    // Like the dashboard: the user switches account, then the session is read again.
    async as(role) {
      wallet.switchAccount(a[role]);
      await service.getSession();
    }
  };
}

const realSuite = nodeAvailable
  ? runIssuerServiceContractTests
  : (label) =>
      describe.skip(`${label}: contract rules`, () => {
        it("requires a local Hardhat node", () => {});
      });

realSuite("real adapter on Hardhat", () => freshRegistry());

describeChain("real adapter: wallet and network", () => {
  it("reads no session until the user connects, then connects", async () => {
    const h = await freshRegistry({ connectAs: "issuer", connected: false });
    expect(await h.service.getSession()).toBeNull();

    const session = await h.service.connect();
    expect(session).toEqual({ account: h.addresses.issuer, chainId: 31337 });
    expect(h.wallet.calls).toContain("eth_requestAccounts");
    expect(await h.service.getSession()).toEqual(session);
  });

  it("reports a rejected connection request", async () => {
    const h = await freshRegistry({ connected: false });
    h.wallet.rejectNextRequest("eth_requestAccounts");
    await expect(h.service.connect()).rejects.toMatchObject({ code: "USER_REJECTED" });
  });

  it("notifies account changes and refuses to sign for an account it has not read", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const events = [];
    h.service.subscribe((event) => events.push(event.type));

    h.wallet.switchAccount(h.addresses.otherIssuer);
    expect(events).toEqual(["account"]);

    const issue = () =>
      h.service.issueCredential({ id: newId(), student: h.addresses.student, hash: HASH, title: "Course" });
    await expect(issue()).rejects.toMatchObject({ code: "NOT_CONNECTED" });

    await h.service.getSession();
    await expect(issue()).resolves.toMatchObject({ blockNumber: expect.any(Number) });
  });

  it("treats a locked wallet as disconnected", async () => {
    const h = await freshRegistry();
    h.wallet.lockWallet();
    expect(await h.service.getSession()).toBeNull();
  });

  it("detects a network switch and refuses to send on the wrong network", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const events = [];
    h.service.subscribe((event) => events.push(event.type));

    h.wallet.switchChain("0x1");
    expect(events).toEqual(["chain"]);
    expect((await h.service.getSession()).chainId).toBe(1);
    await expect(
      h.service.issueCredential({ id: newId(), student: h.addresses.student, hash: HASH, title: "Course" })
    ).rejects.toMatchObject({ code: "NETWORK" });
    expect(h.wallet.calls).not.toContain("eth_sendTransaction");

    h.wallet.switchChain("0x7a69");
    await h.service.getSession();
    await expect(
      h.service.issueCredential({ id: newId(), student: h.addresses.student, hash: HASH, title: "Course" })
    ).resolves.toBeTruthy();
  });

  it("reports missing contract code at an address", async () => {
    const h = await freshRegistry();
    const empty = createRealIssuerService({
      ethereum: h.wallet,
      address: "0x000000000000000000000000000000000000dEaD"
    });
    expect(await empty.getContractInfo()).toMatchObject({ hasCode: false, owner: null });
  });

  it("reads the real owner and title limit from the contract", async () => {
    const h = await freshRegistry();
    expect(await h.service.getContractInfo()).toEqual({
      address: h.address,
      chainId: 31337,
      hasCode: true,
      owner: h.addresses.owner,
      maxTitleBytes: 100
    });
  });
});

describeChain("real adapter: transactions", () => {
  it("returns the mined transaction hash and block only after a successful receipt", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const states = [];
    const receipt = await h.service.issueCredential(
      { id: newId(), student: h.addresses.student, hash: HASH, title: "Machine Learning Course" },
      (update) => states.push(update)
    );

    expect(receipt.transactionHash).toMatch(/^0x[0-9a-f]{64}$/);
    const onChain = await rpc("eth_getTransactionReceipt", [receipt.transactionHash]);
    expect(onChain.status).toBe("0x1");
    expect(Number(onChain.blockNumber)).toBe(receipt.blockNumber);

    expect(states.map((update) => update.state)).toEqual([
      "checking",
      "awaiting-signature",
      "pending",
      "confirmed"
    ]);
    expect(states[2].transactionHash).toBe(receipt.transactionHash);
  });

  it("records nothing when the user rejects the transaction in the wallet", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const id = newId();
    h.wallet.rejectNextRequest("eth_sendTransaction");

    await expect(
      h.service.issueCredential({ id, student: h.addresses.student, hash: HASH, title: "Course" })
    ).rejects.toMatchObject({ code: "USER_REJECTED" });
    expect(await h.service.credentialExists(id)).toBe(false);
  });

  it("never asks the wallet to sign a call the contract would reject", async () => {
    const h = await freshRegistry({ connectAs: "stranger" });
    await expect(
      h.service.issueCredential({ id: newId(), student: h.addresses.student, hash: HASH, title: "Course" })
    ).rejects.toMatchObject({ code: "CONTRACT_REVERT", reason: "Caller is not an authorized issuer" });
    expect(h.wallet.calls).not.toContain("eth_sendTransaction");
  });

  it("reports a transaction that is mined but fails, with its hash", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const id = newId();

    // A real race: the owner removes the issuer after the dashboard's checks
    // passed but before the issuer's transaction is mined. Both land in the
    // same block, the owner's first, so the issuer's transaction fails.
    await rpc("evm_setAutomine", [false]);
    try {
      h.wallet.beforeNextSend(() =>
        rpc("eth_sendTransaction", [
          {
            from: h.addresses.owner,
            to: h.address,
            data: encodeCall("removeIssuer", [h.addresses.issuer]),
            // A much higher tip, so the block includes it first.
            maxPriorityFeePerGas: "0xba43b7400", // 50 gwei
            maxFeePerGas: "0x174876e800" // 100 gwei
          }
        ])
      );

      let pending = null;
      const result = h.service
        .issueCredential({ id, student: h.addresses.student, hash: HASH, title: "Course" }, (update) => {
          if (update.state === "pending") pending = update;
        })
        .then(
          (value) => ({ value }),
          (error) => ({ error })
        );

      await vi.waitFor(() => expect(pending).toBeTruthy(), { timeout: 10_000 });
      await rpc("evm_mine");

      const outcome = await Promise.race([
        result,
        new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), 15_000))
      ]);
      expect(outcome.error).toMatchObject({
        code: "TRANSACTION_FAILED",
        transactionHash: pending.transactionHash
      });
      expect((await rpc("eth_getTransactionReceipt", [pending.transactionHash])).status).toBe("0x0");
      expect(await h.service.credentialExists(id)).toBe(false);
    } finally {
      await rpc("evm_setAutomine", [true]);
    }
  });

  it("never reports a duplicate ID as issued, even while the first is still pending", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const input = { id: newId(), student: h.addresses.student, hash: HASH, title: "Course" };

    // The simulation reads the latest block, which does not contain the
    // pending first transaction. Depending on how the wallet estimates gas,
    // the duplicate is refused before signing or fails once mined. Either
    // way it must end as an error, and only one record may exist.
    await rpc("evm_setAutomine", [false]);
    try {
      let pending = null;
      const first = h.service.issueCredential(input, (update) => {
        if (update.state === "pending") pending = update;
      });
      await vi.waitFor(() => expect(pending).toBeTruthy(), { timeout: 10_000 });

      const second = h.service.issueCredential(input).then(
        (value) => ({ value }),
        (error) => ({ error })
      );
      // Give the duplicate time to be refused or to reach the mempool.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await rpc("evm_mine");

      await expect(within_(first, 15_000, "first receipt")).resolves.toMatchObject({
        transactionHash: pending.transactionHash
      });
      const outcome = await within_(second, 15_000, "second outcome");
      expect(outcome.value).toBeUndefined();
      expect(["CONTRACT_REVERT", "TRANSACTION_FAILED"]).toContain(outcome.error.code);

      const ids = (await h.service.listCredentials({ issuer: h.addresses.issuer })).map((r) => r.credentialId);
      expect(ids).toEqual([input.id]);
    } finally {
      await rpc("evm_setAutomine", [true]);
    }
  });
});

describeChain("real adapter: lists rebuilt from events", () => {
  it("lists every issuer from IssuerAdded/IssuerRemoved with current authorization", async () => {
    const h = await freshRegistry();
    const { issuer, otherIssuer, removed } = h.addresses;

    expect(await h.service.listIssuers()).toEqual([
      { address: issuer, authorized: true },
      { address: otherIssuer, authorized: true },
      { address: removed, authorized: false }
    ]);

    await h.service.addIssuer(removed);
    await h.service.removeIssuer(issuer);
    expect(await h.service.listIssuers()).toEqual([
      { address: issuer, authorized: false },
      { address: otherIssuer, authorized: true },
      { address: removed, authorized: true }
    ]);
  });

  it("lists credentials from CredentialIssued and reads current status from the contract", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const id = newId();
    await h.service.issueCredential({ id, student: h.addresses.student, hash: HASH, title: "Fresh" });

    const all = await h.service.listCredentials();
    expect(all.map((record) => record.title)).toEqual([
      "Fresh",
      "Seed from other issuer",
      "Seed from removed issuer"
    ]);
    expect((await h.service.listCredentials({ issuer: h.addresses.removed })).map((r) => r.title)).toEqual([
      "Seed from removed issuer"
    ]);

    // Revoked outside the dashboard: the list must show the contract's state.
    await directCall(h.address, h.addresses.owner, "revokeCredential", [id]);
    const [fresh] = await h.service.listCredentials({ issuer: h.addresses.issuer });
    expect(fresh).toMatchObject({ credentialId: id, revoked: true });
  });

  it("starts over when the chain goes back (local node restarted or reverted)", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const snapshot = await rpc("evm_snapshot");
    await h.service.issueCredential({ id: newId(), student: h.addresses.student, hash: HASH, title: "Temporary" });
    expect(await h.service.listCredentials({ issuer: h.addresses.issuer })).toHaveLength(1);

    await rpc("evm_revert", [snapshot]);
    expect(await h.service.listCredentials({ issuer: h.addresses.issuer })).toEqual([]);
  });
});

describe("real adapter: no MetaMask", () => {
  it("reports that MetaMask is missing", async () => {
    const service = createRealIssuerService({ ethereum: undefined });
    expect(service.hasWallet).toBe(false);
    expect(await service.getSession()).toBeNull();
    await expect(service.connect()).rejects.toMatchObject({
      code: "UNAVAILABLE",
      message: "MetaMask is not installed in this browser."
    });
  });

  it("tells the user in the dashboard", async () => {
    renderDashboard(createRealIssuerService({ ethereum: undefined }));
    expect(await screen.findByText("MetaMask is not installed")).toBeInTheDocument();
  });
});

function renderDashboard(service, path = "/issuer") {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/issuer/*" element={<IssuerApp service={service} />} />
      </Routes>
    </MemoryRouter>
  );
  return user;
}

describeChain("dashboard with the real adapter", () => {
  it("shows a rejected MetaMask connection", async () => {
    const h = await freshRegistry({ connectAs: "issuer", connected: false });
    h.wallet.rejectNextRequest("eth_requestAccounts");
    const user = renderDashboard(h.service);

    await user.click(await screen.findByRole("button", { name: "Connect MetaMask" }));
    expect(await screen.findByText("Could not connect")).toBeInTheDocument();
    expect(screen.getByText(/rejected in MetaMask/)).toBeInTheDocument();
  });

  it("connects, reads the role from the contract and shows no mock banner", async () => {
    const h = await freshRegistry({ connectAs: "owner", connected: false });
    const user = renderDashboard(h.service);
    await user.click(await screen.findByRole("button", { name: "Connect MetaMask" }));

    expect(await screen.findByText("Contract owner: yes")).toBeInTheDocument();
    expect(screen.getByText("Authorized issuer: no")).toBeInTheDocument();
    expect(screen.queryByText("MOCK MODE")).not.toBeInTheDocument();
  });

  it("clears the old role at once when the account changes", async () => {
    const h = await freshRegistry({ connectAs: "owner" });
    renderDashboard(h.service);
    expect(await screen.findByText("Contract owner: yes")).toBeInTheDocument();

    // Record every render: the new wallet must never appear with the old role.
    const strangerShort = h.addresses.stranger.slice(0, 6);
    const staleViews = [];
    const observer = new MutationObserver(() => {
      const text = document.body.textContent;
      if (text.includes(strangerShort) && text.includes("Contract owner: yes")) staleViews.push(text);
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });

    h.wallet.switchAccount(h.addresses.stranger);
    await waitFor(() => expect(screen.queryByText("Contract owner: yes")).not.toBeInTheDocument());
    expect(await screen.findByText("This wallet has no issuer permissions")).toBeInTheDocument();
    expect(screen.getByText("Contract owner: no")).toBeInTheDocument();

    observer.disconnect();
    expect(staleViews).toEqual([]);
  });

  it("blocks the dashboard on the wrong network", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    renderDashboard(h.service);
    await screen.findByText("Authorized issuer: yes");

    h.wallet.switchChain("0xaa36a7");
    expect(await screen.findByText("Wrong network")).toBeInTheDocument();
    expect(screen.getByText(/chain 11155111/)).toBeInTheDocument();
  });

  it("issues a credential on-chain from the form, with the real hash, hash and block", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const user = renderDashboard(h.service, "/issuer/issue");
    const pdfText = "%PDF-1.7\nReal issuance test";

    await screen.findByRole("heading", { level: 1, name: "Issue a credential" });
    await user.type(screen.getByLabelText("Student wallet address"), h.addresses.student);
    await user.type(screen.getByLabelText("Credential title"), "Blockchain Fundamentals");
    await user.upload(screen.getByLabelText("Credential PDF"), new File([pdfText], "c.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Continue to review" }));

    await screen.findByText("Review before signing");
    expect(screen.getByText(keccakText(pdfText))).toBeInTheDocument();
    // A PDF never registered before: no duplicate warning.
    expect(screen.queryByText(/already has a credential for this exact PDF/)).not.toBeInTheDocument();
    expect(screen.queryByText(/registered for another student/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Sign and issue" }));

    expect(await screen.findByText("Credential registered", {}, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.getByText(/now on the blockchain/)).toBeInTheDocument();
    const status = screen.getByText(/^Transaction confirmed$/).closest(".ia-tx");
    expect(within(status).getByText(/^0x[0-9a-f]{64}$/)).toBeInTheDocument();

    const [record] = await h.service.listCredentials({ issuer: h.addresses.issuer });
    expect(record).toMatchObject({
      title: "Blockchain Fundamentals",
      documentHash: keccakText(pdfText),
      studentAddress: h.addresses.student,
      revoked: false
    });
  });

  it("warns when the same student already has this exact PDF, without blocking", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const pdfText = "%PDF-1.7\nDuplicate test";
    await h.service.issueCredential({
      id: newId(),
      student: h.addresses.student,
      hash: keccakText(pdfText),
      title: "First copy"
    });

    const user = renderDashboard(h.service, "/issuer/issue");
    await screen.findByRole("heading", { level: 1, name: "Issue a credential" });
    await user.type(screen.getByLabelText("Student wallet address"), h.addresses.student);
    await user.type(screen.getByLabelText("Credential title"), "Second copy");
    await user.upload(screen.getByLabelText("Credential PDF"), new File([pdfText], "c.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Continue to review" }));

    expect(await screen.findByText("This student already has a credential for this exact PDF")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "First copy" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Sign and issue" })).toBeEnabled();
  });

  it("revokes on-chain and shows the status only after confirmation", async () => {
    const h = await freshRegistry({ connectAs: "issuer" });
    const id = newId();
    await h.service.issueCredential({ id, student: h.addresses.student, hash: HASH, title: "To revoke" });

    const user = renderDashboard(h.service, `/issuer/credentials/${id}`);
    await screen.findByRole("heading", { level: 1, name: "To revoke" });
    await user.click(screen.getByRole("button", { name: "Revoke credential" }));
    const dialog = screen.getByRole("dialog", { name: "Revoke this credential?" });
    expect(within(dialog).getByText(/cannot be undone/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Revoke permanently" }));

    expect(await screen.findByText("Credential revoked", {}, { timeout: 20_000 })).toBeInTheDocument();
    expect((await h.service.getCredential(id)).revoked).toBe(true);
    await waitFor(() => expect(screen.getAllByText("Revoked").length).toBeGreaterThan(0));
  });

  it("lets the owner authorize an issuer on-chain", async () => {
    const h = await freshRegistry({ connectAs: "owner" });
    const user = renderDashboard(h.service, "/issuer/admin/issuers");
    await screen.findByText("Known issuer wallets");
    await screen.findAllByText("Authorized");

    await user.type(screen.getByLabelText("Issuer wallet address"), h.addresses.stranger);
    await user.click(screen.getByRole("button", { name: "Authorize issuer" }));
    // The success line is "Authorized <code>0x…</code>.", split across elements.
    await screen.findByText(
      (_, element) =>
        element?.tagName === "P" && element.textContent === `Authorized ${h.addresses.stranger}.`,
      {},
      { timeout: 20_000 }
    );

    expect((await h.service.getRoles(h.addresses.stranger)).isAuthorizedIssuer).toBe(true);
  });
});
