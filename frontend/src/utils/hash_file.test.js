
import { describe, it, expect } from "vitest";
import { hashFile } from "./hash_file";

describe("hashFile", () => {
  it("should generate the same hash for identical files", async () => {
    const file1 = new Blob(["Hello certificate"]);
    const file2 = new Blob(["Hello certificate"]);

    const hash1 = await hashFile(file1);
    const hash2 = await hashFile(file2);

    expect(hash1).toBe(hash2);
  });

  it("should generate different hashes when file content changes", async () => {
    const file1 = new Blob(["Hello certificate"]);
    const file2 = new Blob(["Hello certificates"]);

    const hash1 = await hashFile(file1);
    const hash2 = await hashFile(file2);

    expect(hash1).not.toBe(hash2);
  });

  it("should return a valid Keccak-256 hash", async () => {
    const file = new Blob(["Test PDF content"]);

    const hash = await hashFile(file);

    expect(hash).toMatch(/^0x[0-9a-fA-F]{64}$/);
  });
});
