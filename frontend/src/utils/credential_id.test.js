
import { describe, it, expect } from "vitest";
import { isValidCredentialId } from "./credential_id";

describe("isValidCredentialId", () => {

  it("should accept a valid credential ID", () => {
    const id = "0x" + "a".repeat(64);

    expect(isValidCredentialId(id)).toBe(true);
  });

  it("should accept uppercase hexadecimal characters", () => {
    const id = "0x" + "ABCDEF0123456789".repeat(4);

    expect(isValidCredentialId(id)).toBe(true);
  });

  it("should reject a regular credential label", () => {
    expect(isValidCredentialId("CRED-2024-88412")).toBe(false);
  });

  it("should reject an ID with the wrong length", () => {
    const id = "0x" + "a".repeat(63);

    expect(isValidCredentialId(id)).toBe(false);
  });

  it("should reject an ID without the 0x prefix", () => {
    const id = "a".repeat(64);

    expect(isValidCredentialId(id)).toBe(false);
  });

  it("should reject an ID containing invalid characters", () => {
    const id = "0x" + "g".repeat(64);

    expect(isValidCredentialId(id)).toBe(false);
  });

  it("should reject null or undefined", () => {
    expect(isValidCredentialId(null)).toBe(false);
    expect(isValidCredentialId(undefined)).toBe(false);
  });
});
