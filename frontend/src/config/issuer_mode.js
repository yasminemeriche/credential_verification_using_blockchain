// Chooses the issuer service. Anything other than the exact word "mock" means
// the real blockchain, so simulated data can never appear by accident.
export function resolveIssuerMode(value) {
  return value === "mock" ? "mock" : "real";
}

export const ISSUER_MODE = resolveIssuerMode(
  import.meta.env.VITE_ISSUER_SERVICE
);
