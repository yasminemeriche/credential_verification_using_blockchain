// These helpers only decide what the interface shows. The contract (or the mock
// service) makes the real decision for every transaction.
export const sameAddress = (a, b) =>
  Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

// Mirrors the permission check in CredentialRegistry.revokeCredential.
export function canRevoke(record, account, roles) {
  if (!record || record.revoked || !account || !roles) return false;

  return Boolean(
    roles.isOwner ||
      (roles.isAuthorizedIssuer && sameAddress(record.issuerAddress, account))
  );
}

export const canIssue = (roles) => Boolean(roles?.isAuthorizedIssuer);

export const canManageIssuers = (roles) => Boolean(roles?.isOwner);

export const canListCredentials = (roles) =>
  Boolean(roles?.isOwner || roles?.isAuthorizedIssuer || roles?.isRemovedIssuer);

export function describeRole(roles) {
  if (!roles) return "Not connected";
  if (roles.isOwner && roles.isAuthorizedIssuer) {
    return "Contract owner and authorized issuer";
  }
  if (roles.isOwner) return "Contract owner";
  if (roles.isAuthorizedIssuer) return "Authorized issuer";
  if (roles.isRemovedIssuer) return "Removed issuer";
  return "Unauthorized wallet";
}
