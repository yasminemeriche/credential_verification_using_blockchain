// Every adapter reports problems with this one error type, so pages never need
// to know whether the mock or the blockchain produced them.
export const ERROR_CODES = {
  NOT_CONNECTED: "NOT_CONNECTED",
  INVALID_INPUT: "INVALID_INPUT",
  CONTRACT_REVERT: "CONTRACT_REVERT",
  USER_REJECTED: "USER_REJECTED",
  TRANSACTION_FAILED: "TRANSACTION_FAILED",
  NETWORK: "NETWORK",
  UNAVAILABLE: "UNAVAILABLE",
  UNKNOWN: "UNKNOWN"
};

export class IssuerServiceError extends Error {
  constructor(code, message, { reason = null, cause } = {}) {
    super(message, { cause });
    this.name = "IssuerServiceError";
    this.code = code;
    this.reason = reason;
  }
}

// Keys are the exact require() messages in CredentialRegistry.sol.
export const REVERT_MESSAGES = {
  "Only the contract admin can do this":
    "Only the contract owner can manage issuers.",
  "Issuer address cannot be zero":
    "The issuer wallet cannot be the zero address.",
  "Issuer is already authorized":
    "This wallet is already an authorized issuer.",
  "Issuer is not authorized":
    "This wallet is not currently an authorized issuer.",
  "Caller is not an authorized issuer":
    "The connected wallet is not an authorized issuer.",
  "Credential ID cannot be zero": "The credential ID cannot be zero.",
  "Credential ID has already been used":
    "This credential ID has already been used. Go back and review again to generate a new one.",
  "Student address cannot be zero":
    "The student wallet cannot be the zero address.",
  "Document hash cannot be zero": "The document hash cannot be zero.",
  "Title cannot be empty": "The credential title cannot be empty.",
  "Title must be at most 100 bytes":
    "The credential title is longer than 100 UTF-8 bytes.",
  "Timestamp exceeds uint64":
    "The block timestamp is not supported by the contract.",
  "Credential does not exist": "No credential with this ID exists.",
  "Only the original issuer or admin can revoke":
    "Only the contract owner, or the original issuer while still authorized, can revoke this credential.",
  "Credential is already revoked":
    "This credential has already been revoked."
};

export function contractRevert(reason, cause) {
  return new IssuerServiceError(
    ERROR_CODES.CONTRACT_REVERT,
    REVERT_MESSAGES[reason] ?? `The contract rejected the request: ${reason}`,
    { reason, cause }
  );
}

export function toIssuerError(error) {
  if (error instanceof IssuerServiceError) return error;

  return new IssuerServiceError(
    ERROR_CODES.UNKNOWN,
    error?.message || "Something went wrong.",
    { cause: error }
  );
}
