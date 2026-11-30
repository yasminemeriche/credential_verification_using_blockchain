import { describe, it, expect } from "vitest";
import { shortAddress, formatDate } from "./format";

describe("shortAddress", () => {
  it("should shorten a wallet address", () => {
    const address = "0x1234567890abcdef1234567890abcdef12345678";

    expect(shortAddress(address)).toBe("0x1234…5678");
  });
});

describe("formatDate", () => {
  it("should convert a Unix timestamp into a readable UTC date", () => {
    const result = formatDate(0);

    expect(result).toContain("1 January 1970");
    expect(result).toContain("UTC");
  });
});