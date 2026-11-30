const ISSUERS = {};

export function issuerName(address) {
  return ISSUERS[address.toLowerCase()] ?? "Unknown issuer";
}