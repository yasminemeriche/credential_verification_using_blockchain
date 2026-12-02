import { describe, it, expect, beforeEach } from "vitest";
import { ZeroAddress, ZeroHash, id as keccakText } from "ethers";

/*
  Contract-rule tests written only against the service interface.
  The mock runs them now; the real adapter will run the same tests against a
  local Hardhat node in milestone 3, which keeps both adapters identical.

  makeHarness() must return:
    service              the adapter under test
    as(role)             switches the wallet: owner | issuer | otherIssuer | removed | stranger
    addresses            { owner, issuer, otherIssuer, removed, stranger, student }
*/

const HASH = keccakText("shared-suite:pdf-bytes");
const newId = (label) => keccakText(`shared-suite:${label}:${Math.random()}`);

const reverts = (reason) => ({ code: "CONTRACT_REVERT", reason });

export function runIssuerServiceContractTests(label, makeHarness) {
  describe(`${label}: contract rules`, () => {
    let h;
    let service;

    beforeEach(async () => {
      h = await makeHarness();
      service = h.service;
    });

    const issue = (id, overrides = {}) =>
      service.issueCredential({
        id,
        student: h.addresses.student,
        hash: HASH,
        title: "Machine Learning Course",
        ...overrides
      });

    describe("roles", () => {
      it("reports the owner, who is not automatically an issuer", async () => {
        const roles = await service.getRoles(h.addresses.owner);
        expect(roles).toEqual({ isOwner: true, isAuthorizedIssuer: false });
      });

      it("reports an authorized issuer", async () => {
        expect(await service.getRoles(h.addresses.issuer)).toEqual({
          isOwner: false,
          isAuthorizedIssuer: true
        });
      });

      it("reports removed and unknown wallets as having no role", async () => {
        for (const address of [h.addresses.removed, h.addresses.stranger]) {
          expect(await service.getRoles(address)).toEqual({
            isOwner: false,
            isAuthorizedIssuer: false
          });
        }
      });

      it("lists the removed issuer as known but not authorized", async () => {
        const issuers = await service.listIssuers();
        expect(issuers).toContainEqual({ address: h.addresses.removed, authorized: false });
        expect(issuers).toContainEqual({ address: h.addresses.issuer, authorized: true });
      });
    });

    describe("issuing", () => {
      it("stores all seven fields, with the caller as issuer", async () => {
        await h.as("issuer");
        const id = newId("store");
        const receipt = await issue(id);

        expect(receipt.transactionHash).toBeTruthy();
        const record = await service.getCredential(id);
        expect(record).toMatchObject({
          credentialId: id,
          studentAddress: h.addresses.student,
          issuerAddress: h.addresses.issuer,
          documentHash: HASH,
          title: "Machine Learning Course",
          revoked: false
        });
        expect(Number.isInteger(record.issuedAt)).toBe(true);
        expect(await service.credentialExists(id)).toBe(true);
      });

      it("reports progress in order", async () => {
        await h.as("issuer");
        const states = [];
        await service.issueCredential(
          { id: newId("progress"), student: h.addresses.student, hash: HASH, title: "Course" },
          (update) => states.push(update.state)
        );
        expect(states).toEqual(["checking", "awaiting-signature", "pending", "confirmed"]);
      });

      it.each(["owner", "removed", "stranger"])("rejects issuance by the %s", async (role) => {
        await h.as(role);
        await expect(issue(newId(role))).rejects.toMatchObject(
          reverts("Caller is not an authorized issuer")
        );
      });

      it("rejects a duplicate credential ID", async () => {
        await h.as("issuer");
        const id = newId("duplicate");
        await issue(id);
        await expect(issue(id)).rejects.toMatchObject(
          reverts("Credential ID has already been used")
        );
      });

      it("rejects zero values in the contract's order", async () => {
        await h.as("issuer");
        await expect(issue(ZeroHash)).rejects.toMatchObject(reverts("Credential ID cannot be zero"));
        await expect(issue(newId("z1"), { student: ZeroAddress })).rejects.toMatchObject(
          reverts("Student address cannot be zero")
        );
        await expect(issue(newId("z2"), { hash: ZeroHash })).rejects.toMatchObject(
          reverts("Document hash cannot be zero")
        );
        await expect(issue(newId("z3"), { title: "" })).rejects.toMatchObject(
          reverts("Title cannot be empty")
        );
      });

      it("limits the title to 100 UTF-8 bytes", async () => {
        await h.as("issuer");
        await expect(issue(newId("t100"), { title: "a".repeat(100) })).resolves.toBeTruthy();
        await expect(issue(newId("t101"), { title: "a".repeat(101) })).rejects.toMatchObject(
          reverts("Title must be at most 100 bytes")
        );
        await expect(issue(newId("tutf"), { title: "é".repeat(51) })).rejects.toMatchObject(
          reverts("Title must be at most 100 bytes")
        );
      });

      it("rejects malformed values before contacting the contract", async () => {
        await h.as("issuer");
        await expect(issue("0x1234")).rejects.toMatchObject({ code: "INVALID_INPUT" });
        await expect(issue(newId("bad"), { student: "not-an-address" })).rejects.toMatchObject({
          code: "INVALID_INPUT"
        });
      });
    });

    describe("reading", () => {
      it("returns null and false for an unknown ID", async () => {
        const unknown = newId("unknown");
        expect(await service.getCredential(unknown)).toBeNull();
        expect(await service.credentialExists(unknown)).toBe(false);
      });

      it("lists credentials by issuer, newest first", async () => {
        await h.as("issuer");
        const first = newId("list-1");
        const second = newId("list-2");
        await issue(first);
        await issue(second);

        const own = await service.listCredentials({ issuer: h.addresses.issuer });
        expect(own.every((record) => record.issuerAddress === h.addresses.issuer)).toBe(true);
        const ids = own.map((record) => record.credentialId);
        expect(ids.indexOf(second)).toBeLessThan(ids.indexOf(first));

        const all = await service.listCredentials();
        expect(all.length).toBeGreaterThan(own.length);
      });
    });

    describe("revocation", () => {
      it("lets the original authorized issuer revoke, changing only the status", async () => {
        await h.as("issuer");
        const id = newId("revoke-own");
        await issue(id);
        const before = await service.getCredential(id);

        await service.revokeCredential(id);
        expect(await service.getCredential(id)).toEqual({ ...before, revoked: true });
      });

      it("lets the owner revoke a credential issued by someone else", async () => {
        await h.as("issuer");
        const id = newId("revoke-owner");
        await issue(id);

        await h.as("owner");
        await service.revokeCredential(id);
        expect((await service.getCredential(id)).revoked).toBe(true);
      });

      it.each(["otherIssuer", "stranger", "removed"])(
        "rejects revocation by %s",
        async (role) => {
          await h.as("issuer");
          const id = newId(`revoke-${role}`);
          await issue(id);

          await h.as(role);
          await expect(service.revokeCredential(id)).rejects.toMatchObject(
            reverts("Only the original issuer or admin can revoke")
          );
        }
      );

      it("rejects a second revocation and an unknown ID", async () => {
        await h.as("owner");
        const [active] = (await service.listCredentials()).filter((record) => !record.revoked);
        await service.revokeCredential(active.credentialId);

        await expect(service.revokeCredential(active.credentialId)).rejects.toMatchObject(
          reverts("Credential is already revoked")
        );
        await expect(service.revokeCredential(newId("missing"))).rejects.toMatchObject(
          reverts("Credential does not exist")
        );
      });
    });

    describe("issuer management", () => {
      it("lets only the owner add and remove issuers", async () => {
        for (const role of ["issuer", "stranger"]) {
          await h.as(role);
          await expect(service.addIssuer(h.addresses.stranger)).rejects.toMatchObject(
            reverts("Only the contract admin can do this")
          );
          await expect(service.removeIssuer(h.addresses.issuer)).rejects.toMatchObject(
            reverts("Only the contract admin can do this")
          );
        }
      });

      it("adds an issuer, who can then issue", async () => {
        await h.as("owner");
        await service.addIssuer(h.addresses.stranger);
        expect((await service.getRoles(h.addresses.stranger)).isAuthorizedIssuer).toBe(true);

        await h.as("stranger");
        await expect(issue(newId("new-issuer"))).resolves.toBeTruthy();
      });

      it("rejects invalid add and remove requests", async () => {
        await h.as("owner");
        await expect(service.addIssuer(h.addresses.issuer)).rejects.toMatchObject(
          reverts("Issuer is already authorized")
        );
        await expect(service.addIssuer(ZeroAddress)).rejects.toMatchObject(
          reverts("Issuer address cannot be zero")
        );
        await expect(service.removeIssuer(h.addresses.stranger)).rejects.toMatchObject(
          reverts("Issuer is not authorized")
        );
        await expect(service.removeIssuer(ZeroAddress)).rejects.toMatchObject(
          reverts("Issuer address cannot be zero")
        );
      });

      it("removal stops issuing and revoking but keeps credentials valid; reauthorization restores revoking", async () => {
        await h.as("issuer");
        const id = newId("removal");
        await issue(id);

        await h.as("owner");
        await service.removeIssuer(h.addresses.issuer);

        await h.as("issuer");
        await expect(issue(newId("after-removal"))).rejects.toMatchObject(
          reverts("Caller is not an authorized issuer")
        );
        await expect(service.revokeCredential(id)).rejects.toMatchObject(
          reverts("Only the original issuer or admin can revoke")
        );
        expect((await service.getCredential(id)).revoked).toBe(false);

        await h.as("owner");
        await service.addIssuer(h.addresses.issuer);

        await h.as("issuer");
        await service.revokeCredential(id);
        expect((await service.getCredential(id)).revoked).toBe(true);
      });
    });
  });
}
