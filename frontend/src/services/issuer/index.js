import { ISSUER_MODE } from "../../config/issuer_mode.js";

/*
  Both adapters provide:

    mode                             "mock" | "real"
    getSession()                     { account, chainId } or null
    connect() / disconnect()
    subscribe(callback)              returns an unsubscribe function
    getContractInfo()                { address, chainId, hasCode, owner, maxTitleBytes }
    getRoles(account)                { isOwner, isAuthorizedIssuer }
    credentialExists(id)             boolean
    getCredential(id)                seven-field record, or null
    listCredentials({ issuer })      newest first; no issuer = all
    listIssuers()                    [{ address, authorized }]
    issueCredential({ id, student, hash, title }, onStatus)
    revokeCredential(id, onStatus)
    addIssuer(address, onStatus)
    removeIssuer(address, onStatus)  writes return { transactionHash, blockNumber }
    mockControls                     test controls, or null for the real adapter
*/
export async function loadIssuerService(mode = ISSUER_MODE) {
  if (mode === "mock") {
    const { createMockIssuerService } = await import(
      "./issuer_service.mock.js"
    );
    return createMockIssuerService();
  }

  const { createRealIssuerService } = await import("./issuer_service.js");
  return createRealIssuerService();
}
