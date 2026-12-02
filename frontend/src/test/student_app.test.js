import { describe, it, expect, vi } from "vitest";
import { Interface, hexlify, id as keccakText, randomBytes } from "ethers";

/*
  Tests for the student app (frontend-student/), run by this app's Vitest
  because the student app has no test runner of its own. Only its blockchain
  modules are imported, not its React 19 components.

  1. Consistency: both apps use the same address, chain ID, ABI and
     verification rules.
  2. Real behaviour against a CredentialRegistry on the local Hardhat node.
*/

import ABI from "../config/abi.json";
import { APP_BASE_URL, CHAIN_ID, CONTRACT_ADDRESS } from "../config/chain.js";
import { hashFile as verifyPageHash } from "../utils/hash_file.js";
import { decideResult as verifyPageDecide } from "../utils/decide_result.js";
import { createRealIssuerService } from "../services/issuer/issuer_service.js";

import {
  CONTRACT_ABI as STUDENT_ABI,
  CONTRACT_ADDRESS as STUDENT_ADDRESS,
  EXPECTED_CHAIN_ID as STUDENT_CHAIN_ID,
  VERIFICATION_BASE_URL as STUDENT_VERIFY_URL
} from "../../../frontend-student/src/config/contract.js";
import {
  getStudentCredentials,
  verifyCredentialDocument
} from "../../../frontend-student/src/services/realCredentialService.js";
import {
  decideResult as studentDecide,
  hashFile as studentHash
} from "../../../frontend-student/src/utils/verification.js";
import { describeError } from "../../../frontend-student/src/utils/errors.js";

import {
  createTestWallet,
  deployRegistry,
  directCall,
  nodeAvailable,
  testAccounts
} from "./hardhat_wallet.js";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const pdf = (text) => new File([text], "certificate.pdf", { type: "application/pdf" });

describe("student app uses the same deployment and rules as the verification app", () => {
  it("defaults to the same contract address, chain ID and verification page", () => {
    expect(STUDENT_ADDRESS).toBe(CONTRACT_ADDRESS);
    expect(STUDENT_CHAIN_ID).toBe(CHAIN_ID);
    expect(STUDENT_VERIFY_URL).toBe(APP_BASE_URL);
  });

  it("uses functions that exist in the shared ABI with identical signatures", () => {
    const shared = new Interface(ABI);
    const student = new Interface(STUDENT_ABI);
    student.forEachFunction((fragment) => {
      const match = shared.getFunction(fragment.name);
      expect(match.format("full")).toBe(fragment.format("full"));
    });
  });

  it("is read-only: the student ABI has no function that changes state", () => {
    const student = new Interface(STUDENT_ABI);
    const writable = [];
    student.forEachFunction((fragment) => {
      if (!fragment.constant) writable.push(fragment.name);
    });
    expect(writable).toEqual([]);
  });

  it("hashes files exactly like the verification page", async () => {
    for (const content of ["%PDF-1.7 a", "", "é€🎓", new Uint8Array([0, 255, 1, 254])]) {
      const file = new File([content], "x.pdf");
      expect(await studentHash(file)).toBe(await verifyPageHash(file));
    }
  });

  it("decides results exactly like the verification page", () => {
    const hash = "0x" + "ab".repeat(32);
    const other = "0x" + "cd".repeat(32);
    const cases = [
      [null, hash],
      [{ documentHash: hash, revoked: false }, hash],
      [{ documentHash: hash, revoked: false }, other],
      [{ documentHash: hash, revoked: true }, hash],
      [{ documentHash: hash, revoked: true }, other],
      [{ documentHash: hash.toUpperCase().replace("0X", "0x"), revoked: false }, hash]
    ];
    for (const [record, computed] of cases) {
      expect(studentDecide(record, computed)).toBe(verifyPageDecide(record, computed));
    }
  });

  it("explains wallet and network errors", () => {
    expect(describeError({ code: 4001 })).toMatch(/rejected/);
    expect(describeError({ code: "NO_WALLET" })).toMatch(/not installed/);
    expect(describeError({ code: "WRONG_NETWORK", message: "MetaMask is on chain 1." })).toBe(
      "MetaMask is on chain 1."
    );
    expect(describeError(new Error("connect ECONNREFUSED 127.0.0.1:8545"))).toMatch(/could not be reached/);
  });
});

describe("student app without MetaMask", () => {
  it("reports that MetaMask is missing", async () => {
    await expect(
      getStudentCredentials("0x" + "1".repeat(40), { ethereum: undefined })
    ).rejects.toMatchObject({ code: "NO_WALLET" });
  });
});

describe.skipIf(!nodeAvailable)("student app against the real contract", () => {
  // Fresh registry. The issuer issues two credentials to the student and one
  // to another wallet, through the real issuer adapter.
  async function setup() {
    const a = await testAccounts();
    const address = await deployRegistry(a.owner);
    await directCall(address, a.owner, "addIssuer", [a.issuer]);

    const issuerWallet = createTestWallet({ account: a.issuer });
    const issuer = createRealIssuerService({ ethereum: issuerWallet, address, pollingInterval: 100 });
    await issuer.getSession();

    const original = "%PDF-1.7\nOriginal certificate " + Math.random();
    const ids = { first: hexlify(randomBytes(32)), second: hexlify(randomBytes(32)), other: hexlify(randomBytes(32)) };
    await issuer.issueCredential({ id: ids.first, student: a.student, hash: keccakText(original), title: "Machine Learning Course" });
    await issuer.issueCredential({ id: ids.second, student: a.student, hash: keccakText("%PDF second"), title: "Python Course" });
    await issuer.issueCredential({ id: ids.other, student: a.stranger, hash: keccakText("%PDF other"), title: "Other student" });

    const studentWallet = createTestWallet({ account: a.student });
    return { a, address, issuer, ids, original, studentWallet, options: { ethereum: studentWallet, address } };
  }

  it("retrieves exactly the connected student's credentials, newest first", async () => {
    const { a, ids, options } = await setup();
    const records = await getStudentCredentials(a.student, options);

    expect(records.map((record) => record.credentialId)).toEqual([ids.second, ids.first]);
    expect(records.every((record) => record.studentAddress === a.student)).toBe(true);
    expect(records[1]).toMatchObject({
      title: "Machine Learning Course",
      issuerAddress: a.issuer,
      revoked: false
    });
    expect(Number.isInteger(records[1].issuedAt)).toBe(true);
  });

  it("shows another wallet only its own credentials", async () => {
    const { a, ids, address } = await setup();
    const otherWallet = createTestWallet({ account: a.stranger });
    const records = await getStudentCredentials(a.stranger, { ethereum: otherWallet, address });
    expect(records.map((record) => record.credentialId)).toEqual([ids.other]);
  });

  it("returns an empty list for a wallet with no credentials", async () => {
    const { a, address, studentWallet } = await setup();
    expect(await getStudentCredentials(a.removed, { ethereum: studentWallet, address })).toEqual([]);
  });

  it("verifies the original PDF as valid and a modified PDF as a mismatch", async () => {
    const { ids, original, options } = await setup();

    const valid = await verifyCredentialDocument(ids.first, pdf(original), options);
    expect(valid).toMatchObject({ result: "valid", computedHash: keccakText(original) });

    const modified = await verifyCredentialDocument(ids.first, pdf(original + " "), options);
    expect(modified.result).toBe("mismatch");
  });

  it("reports an unknown credential as not found", async () => {
    const { original, options } = await setup();
    const outcome = await verifyCredentialDocument(hexlify(randomBytes(32)), pdf(original), options);
    expect(outcome).toMatchObject({ result: "notFound", record: null });
  });

  it("sees a revocation made in the issuer app on the next read", async () => {
    const { a, ids, original, issuer, options } = await setup();
    expect((await getStudentCredentials(a.student, options))[1].revoked).toBe(false);

    await issuer.revokeCredential(ids.first);

    const reloaded = await getStudentCredentials(a.student, options);
    expect(reloaded.find((record) => record.credentialId === ids.first).revoked).toBe(true);
    expect((await verifyCredentialDocument(ids.first, pdf(original), options)).result).toBe("revoked");
    // Same priority as the verification page: a wrong file is reported first.
    expect((await verifyCredentialDocument(ids.first, pdf("other"), options)).result).toBe("mismatch");
  });

  it("refuses the wrong network", async () => {
    const { a, options, studentWallet } = await setup();
    studentWallet.switchChain("0xaa36a7");
    await expect(getStudentCredentials(a.student, options)).rejects.toMatchObject({
      code: "WRONG_NETWORK",
      message: expect.stringContaining("chain 11155111")
    });
  });

  it("detects a missing contract deployment", async () => {
    const { a, studentWallet } = await setup();
    await expect(
      getStudentCredentials(a.student, {
        ethereum: studentWallet,
        address: "0x000000000000000000000000000000000000dEaD"
      })
    ).rejects.toMatchObject({ code: "NO_CONTRACT" });
  });

  it("cannot be used to issue or revoke: the contract rejects a student wallet", async () => {
    const { a, address, ids } = await setup();
    const asStudent = createRealIssuerService({
      ethereum: createTestWallet({ account: a.student }),
      address,
      pollingInterval: 100
    });
    await asStudent.getSession();

    await expect(asStudent.revokeCredential(ids.first)).rejects.toMatchObject({
      reason: "Only the original issuer or admin can revoke"
    });
    await expect(
      asStudent.issueCredential({ id: hexlify(randomBytes(32)), student: a.student, hash: keccakText("x"), title: "Self-issued" })
    ).rejects.toMatchObject({ reason: "Caller is not an authorized issuer" });
  });
});
