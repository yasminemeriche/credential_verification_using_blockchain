import { decideResult, hashFile } from "../utils/verification";

/*
  MOCK SERVICE

  This file simulates reading credentials from Aya's smart contract.
  We use it until the team deploys the contract to a shared network.
*/

// Returns sample credentials for the connected student.
export async function getStudentCredentials(studentAddress) {
  // No wallet connected: no credentials to retrieve.
  if (!studentAddress) {
    return [];
  }

  // Mock records: these represent records stored on the blockchain.
  const mockCredentials = [
    {
      credentialId:
        "0x1111111111111111111111111111111111111111111111111111111111111111",

      studentAddress: studentAddress,

      issuerAddress:
        "0x1234567890123456789012345678901234567890",

      documentHash:
        "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",

      title: "Artificial Intelligence Certificate",

      issuedAt: 1795737600,

      revoked: false,
    },

    {
      credentialId:
        "0x2222222222222222222222222222222222222222222222222222222222222222",

      studentAddress: studentAddress,

      issuerAddress:
        "0x2345678901234567890123456789012345678901",

      documentHash:
        "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",

      title: "Machine Learning Certificate",

      issuedAt: 1795651200,

      revoked: false,
    },

    {
      credentialId:
        "0x3333333333333333333333333333333333333333333333333333333333333333",

      studentAddress: studentAddress,

      issuerAddress:
        "0x3456789012345678901234567890123456789012",

      documentHash:
        "0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",

      title: "Python Programming Certificate",

      issuedAt: 1795564800,

      revoked: true,
    },
  ];

  // Simulate the response of a blockchain read operation.
  return mockCredentials;
}

// Mock version of the document check: same hashing and decision rules as the
// real service, against the sample records above (their hashes are fake, so
// any real PDF gives "mismatch").
export async function verifyCredentialDocument(credentialId, file, studentAddress) {
  const records = await getStudentCredentials(studentAddress || "0x0");
  const record = records.find((item) => item.credentialId === credentialId) ?? null;
  const computedHash = await hashFile(file);
  return { result: decideResult(record, computedHash), computedHash, record };
}
