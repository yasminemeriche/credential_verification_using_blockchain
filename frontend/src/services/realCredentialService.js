
import { getCredentialContract } from "../config/contract";

/*
  REAL BLOCKCHAIN SERVICE

  1. Get all credential IDs belonging to the connected student.
  2. Retrieve the details of each credential.
  3. Return them in the same format as the mock service.
*/

export async function getStudentCredentials(studentAddress) {
  if (!studentAddress) {
    return [];
  }

  const contract = await getCredentialContract();

  // Retrieve the student's credential IDs from the smart contract.
  const credentialIds =
    await contract.getCredentialsByStudent(studentAddress);

  // Retrieve the details of every credential.
  const credentials = await Promise.all(
    credentialIds.map(async (id) => {
      const record = await contract.getCredential(id);

      return {
        credentialId: record.credentialId ?? record[0],
        studentAddress: record.studentAddress ?? record[1],
        issuerAddress: record.issuerAddress ?? record[2],
        documentHash: record.documentHash ?? record[3],
        title: record.title ?? record[4],
        issuedAt: Number(record.issuedAt ?? record[5]),
        revoked: record.revoked ?? record[6],
      };
    })
  );

  // Keep revoked credentials: the dashboard must display them too.
  return credentials;
}
