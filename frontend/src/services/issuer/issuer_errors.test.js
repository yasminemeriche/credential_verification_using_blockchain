import { describe, it, expect } from "vitest";
import { getAddress } from "ethers";

import { toServiceError } from "./issuer_service.js";
import { REVERT_MESSAGES } from "./issuer_errors.js";
import { findDuplicates } from "../../utils/find_duplicates.js";

// Error translation for wallet and Ethers errors (no blockchain needed).
describe("toServiceError", () => {
  it("recognises a rejection from MetaMask in every form", () => {
    for (const error of [
      { code: "ACTION_REJECTED" },
      { code: 4001 },
      { code: "UNKNOWN_ERROR", info: { error: { code: 4001 } } }
    ]) {
      expect(toServiceError(error).code).toBe("USER_REJECTED");
    }
  });

  it("explains a MetaMask request that is already waiting", () => {
    expect(toServiceError({ code: -32002 })).toMatchObject({
      code: "UNAVAILABLE",
      message: expect.stringContaining("already has a request waiting")
    });
  });

  it("maps a revert reason to the contract's message", () => {
    const error = toServiceError({ code: "CALL_EXCEPTION", reason: "Credential is already revoked" });
    expect(error).toMatchObject({ code: "CONTRACT_REVERT", reason: "Credential is already revoked" });
    expect(error.message).toBe(REVERT_MESSAGES["Credential is already revoked"]);
  });

  it("treats a failed receipt as a failed transaction", () => {
    expect(toServiceError({ code: "CALL_EXCEPTION", receipt: { status: 0 } }).code).toBe(
      "TRANSACTION_FAILED"
    );
    expect(toServiceError({ code: "TRANSACTION_REPLACED" }).code).toBe("TRANSACTION_FAILED");
  });

  it("recognises network problems", () => {
    expect(toServiceError(new Error("connect ECONNREFUSED 127.0.0.1:8545")).code).toBe("NETWORK");
    expect(toServiceError({ code: "NETWORK_ERROR", message: "" }).code).toBe("NETWORK");
  });

  it("has a message for every revert reason in the contract", () => {
    expect(Object.keys(REVERT_MESSAGES)).toHaveLength(15);
  });
});

describe("findDuplicates", () => {
  const student = getAddress("0x" + "1".repeat(40));
  const other = getAddress("0x" + "2".repeat(40));
  const hash = "0x" + "ab".repeat(32);
  const records = [
    { credentialId: "0x01", studentAddress: student, documentHash: hash, revoked: false },
    { credentialId: "0x02", studentAddress: other, documentHash: hash.toUpperCase().replace("0X", "0x"), revoked: true },
    { credentialId: "0x03", studentAddress: student, documentHash: "0x" + "cd".repeat(32), revoked: false }
  ];

  it("separates the same student from other students, ignoring letter case", () => {
    const result = findDuplicates(records, { student: student.toLowerCase(), hash });
    expect(result.sameStudent.map((r) => r.credentialId)).toEqual(["0x01"]);
    expect(result.otherStudents.map((r) => r.credentialId)).toEqual(["0x02"]);
  });

  it("finds nothing for a new document", () => {
    expect(findDuplicates(records, { student, hash: "0x" + "ef".repeat(32) })).toEqual({
      sameStudent: [],
      otherStudents: []
    });
  });
});
