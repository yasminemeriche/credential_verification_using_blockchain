import { getAddress, isAddress, toUtf8Bytes } from "ethers";

import { isValidCredentialId } from "../../utils/credential_id.js";
import { ERROR_CODES, IssuerServiceError } from "./issuer_errors.js";

// Checks that values can be encoded for the contract call. Both adapters use
// these, so malformed input fails the same way before anything is sent.

export function invalidInput(message) {
  return new IssuerServiceError(ERROR_CODES.INVALID_INPUT, message);
}

// bytes32: returned in lower case, so the same ID always compares equal.
export function encodeBytes32(value, label) {
  if (!isValidCredentialId(value)) {
    throw invalidInput(`${label} is not a bytes32 value.`);
  }
  return value.toLowerCase();
}

// Only 0x addresses; ENS names and other encodings are refused.
export function encodeAddress(value, label) {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value) || !isAddress(value)) {
    throw invalidInput(`${label} is not a valid address.`);
  }
  return getAddress(value);
}

export function encodeText(value, label) {
  if (typeof value !== "string") throw invalidInput(`${label} is not text.`);
  try {
    toUtf8Bytes(value);
  } catch {
    throw invalidInput(`${label} is not valid text.`);
  }
  return value;
}
