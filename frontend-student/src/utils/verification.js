import { keccak256 } from "ethers";

/*
  Document verification, identical to the public verification page:
    hashFile      = frontend/src/utils/hash_file.js
    decideResult  = frontend/src/utils/decide_result.js
  Kept as a copy so the two apps stay independent builds; a test in
  frontend/src/test/student_app.test.js checks both give the same results.
*/

// Keccak-256 of the exact file bytes (the project's hashing standard).
export async function hashFile(file) {
  return keccak256(new Uint8Array(await file.arrayBuffer()));
}

// "notFound" | "mismatch" | "revoked" | "valid"
export function decideResult(record, computedHash) {
  if (!record) return "notFound";

  if (record.documentHash.toLowerCase() !== computedHash.toLowerCase()) {
    return "mismatch";
  }

  if (record.revoked) return "revoked";

  return "valid";
}
