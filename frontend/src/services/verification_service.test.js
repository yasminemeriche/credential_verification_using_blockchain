
import { describe, it, expect } from "vitest";
import { getRecord } from "./verification_service.js";

describe("Blockchain verification service", () => {
  it("should return null when a credential does not exist", async () => {
    const unknownId = "0x" + "1".repeat(64);

    const result = await getRecord(unknownId);

    expect(result).toBeNull();
  });
});
