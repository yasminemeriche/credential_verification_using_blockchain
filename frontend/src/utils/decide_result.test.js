
import { describe, it, expect } from "vitest";
import { decideResult } from "./decide_result";

describe("decideResult", () => {
  const correctHash = "0x" + "a".repeat(64);
  const wrongHash = "0x" + "b".repeat(64);

  it("should return notFound when no record exists", () => {
    expect(decideResult(null, correctHash)).toBe("notFound");
  });

  it("should return valid when hashes match and credential is active", () => {
    const record = {
      documentHash: correctHash,
      revoked: false
    };

    expect(decideResult(record, correctHash)).toBe("valid");
  });

  it("should return mismatch when hashes are different", () => {
    const record = {
      documentHash: correctHash,
      revoked: false
    };

    expect(decideResult(record, wrongHash)).toBe("mismatch");
  });

  it("should return revoked when hashes match but credential is revoked", () => {
    const record = {
      documentHash: correctHash,
      revoked: true
    };

    expect(decideResult(record, correctHash)).toBe("revoked");
  });

  it("should return mismatch before checking revoked status", () => {
    const record = {
      documentHash: correctHash,
      revoked: true
    };

    expect(decideResult(record, wrongHash)).toBe("mismatch");
  });

  it("should compare hashes without considering letter case", () => {
    const record = {
      documentHash: correctHash.toUpperCase().replace("0X", "0x"),
      revoked: false
    };

    expect(decideResult(record, correctHash)).toBe("valid");
  });
});
