// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { id as keccakOfText } from "ethers";

import IssuerApp from "./IssuerApp.jsx";
import {
  MOCK_ADDRESSES,
  createMockIssuerService
} from "../../services/issuer/issuer_service.mock.js";

afterEach(cleanup);

// Test-environment shim: jsdom's File lacks arrayBuffer(), which every browser
// provides and the shared hash_file.js uses. Only the test DOM is changed.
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

const STUDENT = MOCK_ADDRESSES.student;

// Lets the owner authorize the stranger, then connects as the stranger.
async function authorizeStranger(service) {
  service.mockControls.selectIdentity("owner");
  await service.addIssuer(MOCK_ADDRESSES.stranger);
  service.mockControls.selectIdentity("stranger");
}

async function setup(path = "/issuer", identity = null, prepare) {
  const service = createMockIssuerService({ readDelay: 0, mineDelay: 0 });
  if (identity) service.mockControls.selectIdentity(identity);
  await prepare?.(service);

  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/issuer/*" element={<IssuerApp service={service} />} />
        <Route path="*" element={<p>Outside the dashboard</p>} />
      </Routes>
    </MemoryRouter>
  );
  return { service, user };
}

const heading = (name) => screen.findByRole("heading", { level: 1, name });
const nav = () => screen.getByRole("navigation", { name: "Issuer dashboard" });

async function confirmInMockWallet(user) {
  const prompt = await screen.findByRole("dialog", { name: "Simulated wallet confirmation" });
  expect(within(prompt).getByText(/This is not MetaMask/)).toBeInTheDocument();
  await user.click(within(prompt).getByRole("button", { name: "Confirm" }));
}

describe("mock mode and connection", () => {
  it("always shows the MOCK MODE banner", async () => {
    await setup("/issuer", "issuer");
    expect(await screen.findByText("MOCK MODE")).toBeInTheDocument();
    expect(screen.getByText(/No blockchain is contacted/)).toBeInTheDocument();
  });

  it("asks for a wallet first, then reads the role", async () => {
    const { user } = await setup("/issuer");
    await heading("Connect a wallet");

    await user.click(screen.getByRole("button", { name: /Owner only/ }));
    expect(await heading("Credential issuance")).toBeInTheDocument();
    expect(screen.getByText("Contract owner: yes")).toBeInTheDocument();
    expect(screen.getByText("Authorized issuer: no")).toBeInTheDocument();
  });
});

describe("role-based navigation and access", () => {
  const links = () => within(nav()).getAllByRole("link").map((link) => link.textContent);

  it("owner only: manages issuers, cannot issue", async () => {
    await setup("/issuer", "owner");
    await heading("Credential issuance");
    expect(links()).toEqual(["Overview", "Issued credentials", "Issuer managementAdmin", "Network and wallet"]);
    expect(screen.getByText(/not automatically an issuer/)).toBeInTheDocument();
  });

  it("authorized issuer: issues, cannot manage issuers", async () => {
    await setup("/issuer", "issuer");
    await heading("Credential issuance");
    expect(links()).toEqual(["Overview", "Issue credential", "Issued credentials", "Network and wallet"]);
  });

  it("owner and issuer: every page", async () => {
    await setup("/issuer", "dual");
    await heading("Credential issuance");
    expect(links()).toEqual([
      "Overview",
      "Issue credential",
      "Issued credentials",
      "Issuer managementAdmin",
      "Network and wallet"
    ]);
  });

  it("removed issuer: read-only, with an explanation", async () => {
    await setup("/issuer", "removed");
    await heading("Credential issuance");
    expect(links()).toEqual(["Overview", "Issued credentials", "Network and wallet"]);
    expect(screen.getByText("Your issuer authorization was removed")).toBeInTheDocument();
  });

  it("unauthorized wallet: no issuer pages", async () => {
    await setup("/issuer", "stranger");
    await heading("Credential issuance");
    expect(links()).toEqual(["Overview", "Network and wallet"]);
    expect(screen.getByText("This wallet has no issuer permissions")).toBeInTheDocument();
  });

  it.each([
    ["/issuer/issue", "owner", "Issue a credential"],
    ["/issuer/issue", "removed", "Issue a credential"],
    ["/issuer/admin/issuers", "issuer", "Issuer management"],
    ["/issuer/credentials", "stranger", "Issued credentials"]
  ])("blocks %s for %s even when opened directly", async (path, identity, title) => {
    await setup(path, identity);
    await heading(title);
    expect(screen.getByText("This page is not available to your wallet.")).toBeInTheDocument();
  });

  it("redirects unknown issuer paths to the overview", async () => {
    await setup("/issuer/does-not-exist", "issuer");
    expect(await heading("Credential issuance")).toBeInTheDocument();
  });
});

describe("overview", () => {
  it("counts the issuer's own credentials", async () => {
    await setup("/issuer", "issuer");
    const totals = await screen.findByRole("region", { name: "Credential totals" });
    await waitFor(() => expect(within(totals).getByText("5")).toBeInTheDocument());
    expect(within(totals).getByText("4")).toBeInTheDocument();
    expect(within(totals).getByText("1")).toBeInTheDocument();
  });

  it("shows an empty state for an issuer with no credentials", async () => {
    await setup("/issuer", "stranger", authorizeStranger);
    expect(await screen.findByText("No credentials yet")).toBeInTheDocument();
  });

  it("shows an error with a retry when the network is offline", async () => {
    const { service, user } = await setup("/issuer", "issuer");
    await heading("Credential issuance");

    service.mockControls.setScenario("offline");
    expect(await screen.findByText("Could not read the registry")).toBeInTheDocument();
    expect(screen.getByText(/could not be reached/)).toBeInTheDocument();

    // Retrying while still offline keeps the error.
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Could not read the registry")).toBeInTheDocument();

    // Switching wallets while offline must not keep the old wallet on screen.
    service.mockControls.selectIdentity("owner");
    await waitFor(() => expect(screen.getByText("Role unknown")).toBeInTheDocument());
    expect(screen.queryByText("Authorized issuer", { selector: ".ia-sidebar-role" })).not.toBeInTheDocument();
    expect(screen.getByText(MOCK_ADDRESSES.owner.slice(0, 6), { exact: false, selector: "code" })).toBeInTheDocument();

    // Coming back online refreshes automatically.
    service.mockControls.setScenario("normal");
    expect(await heading("Credential issuance")).toBeInTheDocument();
  });
});

describe("issuing a credential", () => {
  const PDF_TEXT = "%PDF-1.7\nMachine Learning certificate";
  // Keccak-256 of the UTF-8 bytes of PDF_TEXT, i.e. of the exact file bytes.
  const EXPECTED_HASH = keccakOfText(PDF_TEXT);
  const pdf = () => new File([PDF_TEXT], "certificate.pdf", { type: "application/pdf" });

  async function fillValidForm(user) {
    await heading("Issue a credential");
    await user.type(screen.getByLabelText("Student wallet address"), STUDENT);
    await user.type(screen.getByLabelText("Credential title"), "Machine Learning Course");
    await user.upload(screen.getByLabelText("Credential PDF"), pdf());
    await user.click(screen.getByRole("button", { name: "Continue to review" }));
  }

  it("shows every validation error and does not continue", async () => {
    const { user } = await setup("/issuer/issue", "issuer");
    await heading("Issue a credential");
    await user.click(screen.getByRole("button", { name: "Continue to review" }));

    expect(await screen.findByText("Student wallet address is required.")).toBeInTheDocument();
    expect(screen.getByText("Credential title is required.")).toBeInTheDocument();
    expect(screen.getByText("Select the credential PDF.")).toBeInTheDocument();
    expect(screen.getByLabelText("Student wallet address")).toHaveFocus();
  });

  it("rejects a zero address and an over-long UTF-8 title", async () => {
    const { user } = await setup("/issuer/issue", "issuer");
    await heading("Issue a credential");
    await user.type(screen.getByLabelText("Student wallet address"), "0x" + "0".repeat(40));
    await user.type(screen.getByLabelText("Credential title"), "é".repeat(51));
    expect(screen.getByText("102 / 100 bytes")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue to review" }));

    expect(await screen.findByText(/cannot be the zero address/)).toBeInTheDocument();
    expect(screen.getByText(/102 bytes; the contract allows 100/)).toBeInTheDocument();
  });

  it("rejects a file that is not really a PDF", async () => {
    const { user } = await setup("/issuer/issue", "issuer");
    await heading("Issue a credential");
    await user.upload(
      screen.getByLabelText("Credential PDF"),
      new File(["not a pdf"], "fake.pdf", { type: "application/pdf" })
    );
    await user.click(screen.getByRole("button", { name: "Continue to review" }));
    expect(await screen.findByText(/content is not a PDF/)).toBeInTheDocument();
  });

  it("hashes the exact bytes, reviews, signs and registers the credential", async () => {
    const { service, user } = await setup("/issuer/issue", "issuer");
    await fillValidForm(user);

    await screen.findByText("Review before signing");
    expect(screen.getByText(EXPECTED_HASH)).toBeInTheDocument();
    const idRow = screen.getByText("Credential ID (random 32 bytes)").closest(".ia-dl-row");
    const reviewedId = within(idRow).getByText(/^0x[0-9a-f]{64}$/).textContent;

    const sign = screen.getByRole("button", { name: "Sign and issue (simulated)" });
    expect(sign).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    await user.click(sign);
    await confirmInMockWallet(user);

    expect(await screen.findByText("Credential registered")).toBeInTheDocument();
    expect(screen.getByText(/Nothing was written to a blockchain/)).toBeInTheDocument();

    const records = await service.listCredentials({ issuer: MOCK_ADDRESSES.issuer });
    expect(records[0]).toMatchObject({
      credentialId: reviewedId,
      title: "Machine Learning Course",
      studentAddress: STUDENT,
      documentHash: EXPECTED_HASH,
      revoked: false
    });
    expect(screen.getByText(`${window.location.origin}/verify/${records[0].credentialId}`)).toBeInTheDocument();
  });

  it("records nothing when the wallet rejects, and allows a retry", async () => {
    const { service, user } = await setup("/issuer/issue", "issuer");
    await fillValidForm(user);
    await screen.findByText("Review before signing");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Sign and issue (simulated)" }));

    const prompt = await screen.findByRole("dialog", { name: "Simulated wallet confirmation" });
    await user.click(within(prompt).getByRole("button", { name: "Reject" }));

    expect(await screen.findByText(/rejected in the wallet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(await service.listCredentials({ issuer: MOCK_ADDRESSES.issuer })).toHaveLength(5);
  });

  it("shows a failed transaction clearly", async () => {
    const { service, user } = await setup("/issuer/issue", "issuer");
    await fillValidForm(user);
    await screen.findByText("Review before signing");
    service.mockControls.setScenario("fail");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Sign and issue (simulated)" }));
    await confirmInMockWallet(user);

    expect(await screen.findByText(/failed after it was submitted/)).toBeInTheDocument();
    expect(screen.getByText("Simulated transaction failed")).toBeInTheDocument();
  });

  it("warns when the same PDF was already registered", async () => {
    const { user } = await setup("/issuer/issue", "issuer");
    await fillValidForm(user);
    await screen.findByText("Review before signing");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Sign and issue (simulated)" }));
    await confirmInMockWallet(user);
    await user.click(await screen.findByRole("button", { name: "Issue another" }));

    await fillValidForm(user);
    expect(await screen.findByText("This student already has a credential for this exact PDF")).toBeInTheDocument();
  });
});

describe("issued credentials list", () => {
  const rows = () => screen.getAllByRole("row").slice(1);

  it("shows only the issuer's own credentials, with search and filters", async () => {
    const { user } = await setup("/issuer/credentials", "issuer");
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.queryByRole("columnheader", { name: "Issuer" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Revoked/ }));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText("Linear Algebra")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^All/ }));
    await user.type(screen.getByLabelText("Search"), "deep");
    expect(rows()).toHaveLength(1);

    await user.clear(screen.getByLabelText("Search"));
    await user.type(screen.getByLabelText("Search"), "no such course");
    expect(screen.getByText("No matching credentials")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rows()).toHaveLength(5);
  });

  it("shows the owner every credential, with the issuer column", async () => {
    await setup("/issuer/credentials", "owner");
    await waitFor(() => expect(rows()).toHaveLength(10));
    expect(screen.getByRole("columnheader", { name: "Issuer" })).toBeInTheDocument();
  });

  it("lets an owner who is also an issuer switch to their own credentials", async () => {
    const { user } = await setup("/issuer/credentials", "dual");
    await waitFor(() => expect(rows()).toHaveLength(3));
    await user.click(screen.getByRole("button", { name: "Issued by me" }));
    await waitFor(() => expect(rows()).toHaveLength(2));
  });

  it("shows an empty state for a new issuer", async () => {
    await setup("/issuer/credentials", "stranger", authorizeStranger);
    expect(await screen.findByText("No credentials issued yet")).toBeInTheDocument();
  });
});

describe("credential details and revocation", () => {
  async function firstActive(service, issuer) {
    const records = await service.listCredentials({ issuer });
    return records.find((record) => !record.revoked);
  }

  async function openDetails(identity, issuer) {
    const probe = createMockIssuerService({ readDelay: 0, mineDelay: 0 });
    const record = await firstActive(probe, issuer);
    const result = await setup(`/issuer/credentials/${record.credentialId}`, identity);
    await heading(record.title);
    return { ...result, record };
  }

  it("shows all seven fields", async () => {
    const { record } = await openDetails("issuer", MOCK_ADDRESSES.issuer);
    for (const value of [record.credentialId, record.studentAddress, record.issuerAddress, record.documentHash]) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.getByText(new RegExp(`Unix ${record.issuedAt}`))).toBeInTheDocument();
  });

  it("lets the original issuer revoke after two confirmations", async () => {
    const { service, user, record } = await openDetails("issuer", MOCK_ADDRESSES.issuer);
    await user.click(screen.getByRole("button", { name: "Revoke credential" }));

    const confirm = screen.getByRole("dialog", { name: "Revoke this credential?" });
    await user.click(within(confirm).getByRole("button", { name: "Revoke permanently" }));
    await confirmInMockWallet(user);

    expect(await screen.findByText("Credential revoked")).toBeInTheDocument();
    expect((await service.getCredential(record.credentialId)).revoked).toBe(true);
  });

  it("cancelling the confirmation changes nothing", async () => {
    const { service, user, record } = await openDetails("issuer", MOCK_ADDRESSES.issuer);
    await user.click(screen.getByRole("button", { name: "Revoke credential" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect((await service.getCredential(record.credentialId)).revoked).toBe(false);
  });

  it("lets the owner revoke another issuer's credential", async () => {
    await openDetails("owner", MOCK_ADDRESSES.otherIssuer);
    expect(screen.getByText("As contract owner you can revoke any credential.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revoke credential" })).toBeEnabled();
  });

  it("does not offer revocation to a different issuer", async () => {
    await openDetails("otherIssuer", MOCK_ADDRESSES.issuer);
    expect(screen.queryByRole("button", { name: "Revoke credential" })).not.toBeInTheDocument();
  });

  it("explains why a removed issuer cannot revoke its own credential", async () => {
    await openDetails("removed", MOCK_ADDRESSES.removed);
    expect(screen.getByText(/your issuer authorization was removed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revoke credential" })).not.toBeInTheDocument();
  });

  it("reports unknown and malformed IDs", async () => {
    await setup(`/issuer/credentials/0x${"9".repeat(64)}`, "owner");
    expect(await screen.findByText("Credential not found")).toBeInTheDocument();
    cleanup();
    await setup("/issuer/credentials/not-an-id", "owner");
    expect(await screen.findByText("Invalid credential ID")).toBeInTheDocument();
  });
});

describe("issuer management", () => {
  const issuerRow = (address) =>
    screen.getAllByRole("row").find((row) => row.textContent.includes(address.slice(0, 6)));

  it("lists known issuers with their status", async () => {
    await setup("/issuer/admin/issuers", "owner");
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(4));
    expect(within(issuerRow(MOCK_ADDRESSES.removed)).getByText("Removed")).toBeInTheDocument();
    expect(within(issuerRow(MOCK_ADDRESSES.issuer)).getByText("Authorized")).toBeInTheDocument();
  });

  it("validates the address and blocks an existing issuer before any transaction", async () => {
    const { user } = await setup("/issuer/admin/issuers", "owner");
    await screen.findAllByText("Authorized");
    const input = screen.getByLabelText("Issuer wallet address");

    await user.type(input, "0x123");
    await user.click(screen.getByRole("button", { name: "Authorize issuer" }));
    expect(screen.getByText(/40 hexadecimal characters/)).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, MOCK_ADDRESSES.issuer);
    await user.click(screen.getByRole("button", { name: "Authorize issuer" }));
    expect(screen.getByText("This wallet is already an authorized issuer.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("authorizes a new issuer", async () => {
    const { service, user } = await setup("/issuer/admin/issuers", "owner");
    await screen.findAllByText("Authorized");
    await user.type(screen.getByLabelText("Issuer wallet address"), MOCK_ADDRESSES.stranger);
    await user.click(screen.getByRole("button", { name: "Authorize issuer" }));
    await confirmInMockWallet(user);

    await waitFor(async () =>
      expect((await service.getRoles(MOCK_ADDRESSES.stranger)).isAuthorizedIssuer).toBe(true)
    );
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(5));
  });

  it("explains removal, removes, and can authorize again", async () => {
    const { service, user } = await setup("/issuer/admin/issuers", "owner");
    await screen.findAllByText("Authorized");
    await user.click(within(issuerRow(MOCK_ADDRESSES.issuer)).getByRole("button", { name: "Remove" }));

    const dialog = screen.getByRole("dialog", { name: "Remove this issuer?" });
    expect(within(dialog).getByText(/can no longer revoke/)).toBeInTheDocument();
    expect(within(dialog).getByText("stay valid")).toBeInTheDocument();
    expect(within(dialog).getByText(/regains both rights/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Remove issuer" }));
    await confirmInMockWallet(user);

    await waitFor(() => expect(within(issuerRow(MOCK_ADDRESSES.issuer)).getByText("Removed")).toBeInTheDocument());

    await user.click(within(issuerRow(MOCK_ADDRESSES.issuer)).getByRole("button", { name: "Authorize again" }));
    await confirmInMockWallet(user);
    await waitFor(async () =>
      expect((await service.getRoles(MOCK_ADDRESSES.issuer)).isAuthorizedIssuer).toBe(true)
    );
  });
});

describe("settings", () => {
  it("shows the mock indicator, wallet, role and contract", async () => {
    await setup("/issuer/settings", "dual");
    expect(await heading("Network and wallet")).toBeInTheDocument();
    expect(screen.getByText("Mock (simulated)")).toBeInTheDocument();
    // Shown in the settings list (and also in the sidebar).
    expect(screen.getByText("Contract owner and authorized issuer", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("Not applicable (mock)")).toBeInTheDocument();
  });

  it("is available before a wallet is connected", async () => {
    await setup("/issuer/settings");
    expect(await heading("Network and wallet")).toBeInTheDocument();
    // Both the connection status and the role read "Not connected".
    expect(screen.getAllByText("Not connected", { selector: "dd" })).toHaveLength(2);
    expect(screen.getByText("No wallet connected")).toBeInTheDocument();
  });
});
