import { describe, it, expect } from "vitest";

import {
  MOCK_ADDRESSES,
  MOCK_IDENTITIES,
  createMockIssuerService
} from "./issuer_service.mock.js";
import { runIssuerServiceContractTests } from "./issuer_service.shared.js";
import { loadIssuerService } from "./index.js";
import { resolveIssuerMode } from "../../config/issuer_mode.js";
import { CHAIN_ID } from "../../config/chain.js";

const fast = () => createMockIssuerService({ readDelay: 0, mineDelay: 0 });

// Shared contract-rule suite. Every mock identity key matches a harness role.
runIssuerServiceContractTests("mock service", async () => {
  const service = fast();
  return {
    service,
    as: async (role) => service.mockControls.selectIdentity(role),
    addresses: MOCK_ADDRESSES
  };
});

describe("mock service: identities and deployments", () => {
  it("offers the five required test identities plus a second issuer", () => {
    expect(MOCK_IDENTITIES.map((identity) => identity.key)).toEqual([
      "owner",
      "issuer",
      "otherIssuer",
      "dual",
      "removed",
      "stranger"
    ]);
  });

  it("starts disconnected and connects as the authorized issuer by default", async () => {
    const service = fast();
    expect(await service.getSession()).toBeNull();
    expect(await service.connect()).toEqual({ account: MOCK_ADDRESSES.issuer, chainId: CHAIN_ID });
  });

  it("gives the dual identity both roles, in its own deployment", async () => {
    const service = fast();
    service.mockControls.selectIdentity("dual");

    expect(await service.getRoles(MOCK_ADDRESSES.dual)).toEqual({
      isOwner: true,
      isAuthorizedIssuer: true
    });
    expect(service.mockControls.getState().deployment).toBe("B");

    // The owner+issuer may issue and revoke anything in its deployment.
    const others = await service.listCredentials({ issuer: MOCK_ADDRESSES.dualIssuer });
    await service.revokeCredential(others[0].credentialId);
    expect((await service.getCredential(others[0].credentialId)).revoked).toBe(true);
  });

  it("keeps the removed issuer's earlier credentials in the registry, some still active", async () => {
    const service = fast();
    const records = await service.listCredentials({ issuer: MOCK_ADDRESSES.removed });
    expect(records.length).toBe(2);
    expect(records.some((record) => !record.revoked)).toBe(true);
  });

  it("returns copies, so callers cannot change stored records", async () => {
    const service = fast();
    const [record] = await service.listCredentials();
    record.revoked = !record.revoked;
    expect((await service.getCredential(record.credentialId)).revoked).toBe(!record.revoked);
  });

  it("finds a credential whatever the letter case of its ID", async () => {
    const service = fast();
    const [record] = await service.listCredentials();
    const upper = "0x" + record.credentialId.slice(2).toUpperCase();
    expect(await service.getCredential(upper)).toMatchObject({ title: record.title });
  });

  it("resets to the seed data", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    await service.addIssuer(MOCK_ADDRESSES.stranger);
    service.mockControls.reset();
    expect((await service.getRoles(MOCK_ADDRESSES.stranger)).isAuthorizedIssuer).toBe(false);
  });
});

describe("mock service: simulated wallet and failures", () => {
  const request = (service) =>
    service.addIssuer(MOCK_ADDRESSES.stranger);

  it("requires a connected wallet for transactions", async () => {
    await expect(request(fast())).rejects.toMatchObject({ code: "NOT_CONNECTED" });
  });

  it("rejects when the simulated wallet prompt is declined, and records nothing", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    service.mockControls.setConfirmHandler(async () => false);

    await expect(request(service)).rejects.toMatchObject({ code: "USER_REJECTED" });
    expect((await service.getRoles(MOCK_ADDRESSES.stranger)).isAuthorizedIssuer).toBe(false);
  });

  it("passes the request details to the wallet prompt", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    let seen = null;
    service.mockControls.setConfirmHandler(async (details) => {
      seen = details;
      return true;
    });

    await request(service);
    expect(seen).toEqual({
      method: "addIssuer",
      details: { issuer: MOCK_ADDRESSES.stranger },
      from: MOCK_ADDRESSES.owner
    });
  });

  it("does not ask the wallet when the contract would reject", async () => {
    const service = fast();
    service.mockControls.selectIdentity("stranger");
    let asked = false;
    service.mockControls.setConfirmHandler(async () => {
      asked = true;
      return true;
    });

    await expect(request(service)).rejects.toMatchObject({ code: "CONTRACT_REVERT" });
    expect(asked).toBe(false);
  });

  it("'wallet rejects' applies to one transaction only", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    service.mockControls.setScenario("reject");

    await expect(request(service)).rejects.toMatchObject({ code: "USER_REJECTED" });
    expect(service.mockControls.getState().scenario).toBe("normal");
    await expect(request(service)).resolves.toBeTruthy();
  });

  it("'transaction fails' fails after pending, with nothing recorded", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    service.mockControls.setScenario("fail");
    const states = [];

    await expect(
      service.addIssuer(MOCK_ADDRESSES.stranger, (update) => states.push(update.state))
    ).rejects.toMatchObject({ code: "TRANSACTION_FAILED" });
    expect(states).toEqual(["checking", "awaiting-signature", "pending"]);
    expect((await service.getRoles(MOCK_ADDRESSES.stranger)).isAuthorizedIssuer).toBe(false);
  });

  it("'network offline' makes reads and writes fail until switched back", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    service.mockControls.setScenario("offline");

    await expect(service.listCredentials()).rejects.toMatchObject({ code: "NETWORK" });
    await expect(request(service)).rejects.toMatchObject({ code: "NETWORK" });

    service.mockControls.setScenario("normal");
    await expect(service.listCredentials()).resolves.toHaveLength(10);
  });

  it("labels its transaction references so they cannot pass for real hashes", async () => {
    const service = fast();
    service.mockControls.selectIdentity("owner");
    const receipt = await request(service);
    expect(receipt.transactionHash).toMatch(/^mock-tx-\d{4}$/);
  });

  it("notifies subscribers when the wallet changes", async () => {
    const service = fast();
    const events = [];
    service.subscribe((event) => events.push(event.type));
    service.mockControls.selectIdentity("owner");
    expect(events).toContain("account");
  });
});

describe("issuer service selection", () => {
  it("uses the mock only for the exact value 'mock'", () => {
    expect(resolveIssuerMode("mock")).toBe("mock");
    for (const value of [undefined, "", "real", "MOCK", "true"]) {
      expect(resolveIssuerMode(value)).toBe("real");
    }
  });

  it("loads the mock adapter in mock mode", async () => {
    expect((await loadIssuerService("mock")).mode).toBe("mock");
  });

  it("loads the blockchain adapter in real mode, never mock data", async () => {
    const service = await loadIssuerService("real");
    expect(service.mode).toBe("real");
    expect(service.mockControls).toBeNull();
  });
});
