
export function decideResult(record, computedHash) {
  if (!record) return "notFound";

  if (record.documentHash.toLowerCase() !== computedHash.toLowerCase()) {
    return "mismatch";
  }

  if (record.revoked) return "revoked";

  return "valid";
}
