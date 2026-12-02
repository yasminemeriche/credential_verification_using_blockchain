import { describe, it, expect } from "vitest";
import { getAddress, keccak256 } from "ethers";

import {
  utf8ByteLength,
  validateAddress,
  validateBytes32,
  validateIssueForm,
  validatePdf,
  validateTitle
} from "./validate_issue_form.js";
import { generateUniqueCredentialId, randomCredentialId } from "./random_credential_id.js";
import { hashFile } from "./hash_file.js";
import { countCredentials, filterCredentials } from "./filter_credentials.js";
import { canIssue, canListCredentials, canManageIssuers, canRevoke, describeRole } from "./issuer_permissions.js";

const VALID = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"; // EIP-55 example
const pdf = (text = "%PDF-1.7\nbody", name = "certificate.pdf", type = "application/pdf") =>
  new File([text], name, { type });

describe("validateAddress", () => {
  it("accepts a checksummed or all-lowercase address and returns the checksum form", () => {
    expect(validateAddress(VALID)).toEqual({ value: VALID, error: "" });
    expect(validateAddress(` ${VALID.toLowerCase()} `).value).toBe(VALID);
  });

  it.each([
    ["", "is required"],
    ["0x123", "40 hexadecimal"],
    [VALID.slice(2), "40 hexadecimal"],
    ["vitalik.eth", "40 hexadecimal"],
    ["0x" + "g".repeat(40), "40 hexadecimal"],
    ["0x5aaeb6053F3E94C9b9A09f33669435E7Ef1BeAed", "checksum"],
    ["0x0000000000000000000000000000000000000000", "zero address"]
  ])("rejects %j", (input, message) => {
    const result = validateAddress(input, "Student wallet address");
    expect(result.value).toBeNull();
    expect(result.error).toContain(message);
  });
});

describe("validateTitle", () => {
  it("measures UTF-8 bytes, not characters", () => {
    expect(utf8ByteLength("é")).toBe(2);
    expect(utf8ByteLength("🎓")).toBe(4);
    expect(validateTitle("é".repeat(50)).value).toBe("é".repeat(50));
    expect(validateTitle("é".repeat(51)).error).toContain("102 bytes");
  });

  it("accepts exactly 100 bytes and rejects 101", () => {
    expect(validateTitle("a".repeat(100)).error).toBe("");
    expect(validateTitle("a".repeat(101)).error).toContain("101 bytes");
  });

  it("trims spaces and rejects empty or blank titles", () => {
    expect(validateTitle("  Python Course  ").value).toBe("Python Course");
    expect(validateTitle("   ").error).toContain("required");
  });

  it("rejects text that cannot be encoded and email addresses", () => {
    expect(validateTitle("Course \uD800").error).toContain("invalid character");
    expect(validateTitle("Course for jane@example.com").error).toContain("email");
  });

  it("uses the given byte limit", () => {
    expect(validateTitle("abcdef", 5).error).toContain("allows 5");
  });
});

describe("validateBytes32", () => {
  it("accepts a non-zero 32-byte value", () => {
    expect(validateBytes32("0x" + "ab".repeat(32), "Hash").error).toBe("");
  });

  it("rejects zero, short and malformed values", () => {
    expect(validateBytes32("0x" + "0".repeat(64), "Hash").error).toContain("cannot be zero");
    expect(validateBytes32("0x1234", "Hash").error).toContain("64 hexadecimal");
    expect(validateBytes32(undefined, "Hash").error).toContain("64 hexadecimal");
  });
});

describe("validatePdf", () => {
  it("accepts a PDF by type or by extension", async () => {
    expect((await validatePdf(pdf())).error).toBe("");
    expect((await validatePdf(pdf("%PDF-1.4", "a.PDF", ""))).error).toBe("");
  });

  it("rejects a missing, empty, wrongly typed or disguised file", async () => {
    expect((await validatePdf(null)).error).toContain("Select");
    expect((await validatePdf(pdf("", "empty.pdf"))).error).toContain("empty");
    expect((await validatePdf(pdf("%PDF-1.7", "notes.txt", "text/plain"))).error).toContain("must be a PDF");
    expect((await validatePdf(pdf("MZ executable", "fake.pdf"))).error).toContain("not a PDF");
  });
});

describe("validateIssueForm", () => {
  it("reports every missing field", async () => {
    const { errors } = await validateIssueForm({ student: "", title: "", file: null });
    expect(Object.keys(errors)).toEqual(["student", "title", "file"]);
  });

  it("returns cleaned values when valid", async () => {
    const file = pdf();
    const { errors, values } = await validateIssueForm({
      student: VALID.toLowerCase(),
      title: " Linear Algebra ",
      file
    });
    expect(errors).toEqual({});
    expect(values).toEqual({ student: VALID, title: "Linear Algebra", file });
  });
});

describe("credential IDs", () => {
  it("are 32 random bytes in the expected format", () => {
    const ids = new Set(Array.from({ length: 50 }, randomCredentialId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("skip IDs that already exist and the zero ID", async () => {
    const candidates = ["0x" + "0".repeat(64), "0x" + "1".repeat(64), "0x" + "2".repeat(64)];
    const used = new Set(["0x" + "1".repeat(64)]);
    const id = await generateUniqueCredentialId(async (value) => used.has(value), () => candidates.shift());
    expect(id).toBe("0x" + "2".repeat(64));
  });

  it("give up after repeated collisions", async () => {
    await expect(
      generateUniqueCredentialId(async () => true, () => "0x" + "3".repeat(64))
    ).rejects.toThrow("unused credential ID");
  });
});

describe("PDF hashing (shared hash_file.js)", () => {
  it("is Keccak-256 of the exact file bytes", async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x00, 0xff]);
    expect(await hashFile(new File([bytes], "x.pdf"))).toBe(keccak256(bytes));
    // Known value: Keccak-256 of the ASCII bytes "hello".
    expect(await hashFile(new File(["hello"], "h.pdf"))).toBe(
      "0x1c8aff950685c2ed4bc3174f3472287b56d9517b9c948127319a09a7a36deac8"
    );
  });

  it("changes when a single byte changes", async () => {
    const a = await hashFile(new File([new Uint8Array([1, 2, 3])], "a.pdf"));
    const b = await hashFile(new File([new Uint8Array([1, 2, 4])], "b.pdf"));
    expect(a).not.toBe(b);
  });
});

describe("filterCredentials", () => {
  const records = [
    { credentialId: "0xaaa1", title: "Machine Learning", revoked: false },
    { credentialId: "0xbbb2", title: "Linear Algebra", revoked: true },
    { credentialId: "0xccc3", title: "Deep Learning", revoked: false }
  ];

  it("filters by status", () => {
    expect(filterCredentials(records, { status: "active" })).toHaveLength(2);
    expect(filterCredentials(records, { status: "revoked" })).toEqual([records[1]]);
  });

  it("searches the title and ID, ignoring case", () => {
    expect(filterCredentials(records, { query: "learning" })).toHaveLength(2);
    expect(filterCredentials(records, { query: "BBB2" })).toEqual([records[1]]);
    expect(filterCredentials(records, { query: "learning", status: "revoked" })).toEqual([]);
  });

  it("counts totals", () => {
    expect(countCredentials(records)).toEqual({ total: 3, active: 2, revoked: 1 });
    expect(countCredentials([])).toEqual({ total: 0, active: 0, revoked: 0 });
  });
});

describe("permission helpers (display only)", () => {
  const me = getAddress("0x" + "a".repeat(40));
  const other = getAddress("0x" + "b".repeat(40));
  const record = { issuerAddress: me, revoked: false };
  const roles = (isOwner, isAuthorizedIssuer, isRemovedIssuer = false) => ({
    isOwner,
    isAuthorizedIssuer,
    isRemovedIssuer
  });

  it("follows revokeCredential: owner, or authorized original issuer", () => {
    expect(canRevoke(record, other, roles(true, false))).toBe(true);
    expect(canRevoke(record, me.toLowerCase(), roles(false, true))).toBe(true);
    expect(canRevoke(record, other, roles(false, true))).toBe(false);
    expect(canRevoke(record, me, roles(false, false, true))).toBe(false);
    expect(canRevoke({ ...record, revoked: true }, other, roles(true, true))).toBe(false);
  });

  it("separates issuing, managing and listing", () => {
    expect(canIssue(roles(true, false))).toBe(false);
    expect(canManageIssuers(roles(true, false))).toBe(true);
    expect(canManageIssuers(roles(false, true))).toBe(false);
    expect(canListCredentials(roles(false, false, true))).toBe(true);
    expect(canListCredentials(roles(false, false))).toBe(false);
  });

  it("describes every role combination", () => {
    expect(describeRole(roles(true, true))).toBe("Contract owner and authorized issuer");
    expect(describeRole(roles(true, false))).toBe("Contract owner");
    expect(describeRole(roles(false, true))).toBe("Authorized issuer");
    expect(describeRole(roles(false, false, true))).toBe("Removed issuer");
    expect(describeRole(roles(false, false))).toBe("Unauthorized wallet");
    expect(describeRole(null)).toBe("Not connected");
  });
});
