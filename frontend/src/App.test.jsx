// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// The verification page talks to a blockchain node; replace only that edge.
vi.mock("./services", () => ({ getRecord: vi.fn() }));
vi.mock("./components/verify/NetworkBadge", () => ({ default: () => null }));
vi.mock("./services/issuer/index.js", async () => {
  const { createMockIssuerService } = await import("./services/issuer/issuer_service.mock.js");
  return { loadIssuerService: async () => createMockIssuerService({ readDelay: 0, mineDelay: 0 }) };
});

import App from "./App.jsx";
import { getRecord } from "./services";

const ID = "0x" + "ab".repeat(32);
const RECORD = {
  credentialId: ID,
  studentAddress: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  issuerAddress: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  documentHash: "0x" + "cd".repeat(32),
  title: "Baseline Course",
  issuedAt: 1795737600,
  revoked: false
};

function open(path) {
  window.history.pushState({}, "", path);
  render(<App />);
}

beforeEach(() => getRecord.mockReset());
afterEach(cleanup);

describe("existing verification routes", () => {
  it("redirects / to the verification page", async () => {
    open("/");
    expect(await screen.findByRole("heading", { name: "Credential Verification" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/verify");
  });

  it("loads a credential from /verify/:credentialId", async () => {
    getRecord.mockResolvedValue(RECORD);
    open(`/verify/${ID}`);

    expect(await screen.findByText("Baseline Course")).toBeInTheDocument();
    expect(getRecord).toHaveBeenCalledWith(ID);
  });

  it("reports an unknown credential", async () => {
    getRecord.mockResolvedValue(null);
    open(`/verify/${ID}`);
    expect(await screen.findByText("Credential not found")).toBeInTheDocument();
  });

  it("still redirects unknown paths to /verify", async () => {
    open("/something-else");
    expect(await screen.findByRole("heading", { name: "Credential Verification" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/verify");
  });
});

describe("issuer route", () => {
  it("loads the issuer dashboard lazily under /issuer", async () => {
    open("/issuer");
    expect(await screen.findByRole("heading", { name: "Connect a wallet" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Credential Verification" })).not.toBeInTheDocument();
  });
});
