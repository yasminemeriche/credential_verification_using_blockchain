
import { USE_MOCK } from "../config/chain.js";

export async function getRecord(credentialId) {
  const service = USE_MOCK
    ? await import("./verification_service.mock.js")
    : await import("./verification_service.js");

  return service.getRecord(credentialId);
}
