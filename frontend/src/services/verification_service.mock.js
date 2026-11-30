
const mockRecords = {};

export async function getRecord(credentialId) {
  return mockRecords[credentialId] ?? null;
}
