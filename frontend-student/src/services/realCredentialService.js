import { getAddress } from "ethers";
import { getCredentialContract } from "../config/contract";
import { decideResult, hashFile } from "../utils/verification";

/*
  REAL BLOCKCHAIN SERVICE

  1. Get all credential IDs belonging to the connected student.
  2. Retrieve the details of each credential.
  3. Return them in the same format as the mock service.

  `options` ({ ethereum, address, chainId }) is only used by tests.
*/

function toRecord(record) {
  return {
    credentialId: record.credentialId ?? record[0],
    studentAddress: record.studentAddress ?? record[1],
    issuerAddress: record.issuerAddress ?? record[2],
    documentHash: record.documentHash ?? record[3],
    title: record.title ?? record[4],
    issuedAt: Number(record.issuedAt ?? record[5]),
    revoked: record.revoked ?? record[6],
  };
}

export async function getStudentCredentials(studentAddress, options) {
  if (!studentAddress) {
    return [];
  }

  const student = getAddress(studentAddress);
  const contract = await getCredentialContract(options);

  // Retrieve the student's credential IDs from the smart contract.
  const credentialIds = await contract.getCredentialsByStudent(student);

  // Retrieve the details of every credential.
  const credentials = await Promise.all(
    credentialIds.map(async (id) => toRecord(await contract.getCredential(id)))
  );

  // Keep revoked credentials: the dashboard must display them too.
  // The contract only lists this wallet's IDs; the filter is a safety net.
  return credentials
    .filter((record) => getAddress(record.studentAddress) === student)
    .reverse();
}

// Verifies a PDF against the credential's current on-chain record, using the
// same hashing and decision rules as the public verification page.
export async function verifyCredentialDocument(credentialId, file, options) {
  const contract = await getCredentialContract(options);
  const computedHash = await hashFile(file);

  // Read the record again: the status may have changed since the list loaded.
  const exists = await contract.credentialExists(credentialId);
  const record = exists ? toRecord(await contract.getCredential(credentialId)) : null;

  return { result: decideResult(record, computedHash), computedHash, record };
}
