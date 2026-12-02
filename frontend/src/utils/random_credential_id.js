import { ZeroHash, hexlify, randomBytes } from "ethers";

const MAX_ATTEMPTS = 5;

// 32 cryptographically random bytes as "0x" + 64 hexadecimal characters.
export function randomCredentialId() {
  return hexlify(randomBytes(32));
}

// Generates an ID that the registry has not used yet.
// `exists` is the service's credentialExists; `generate` is replaceable in tests.
export async function generateUniqueCredentialId(
  exists,
  generate = randomCredentialId
) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const id = generate();
    if (id !== ZeroHash && !(await exists(id))) return id;
  }

  throw new Error("Could not generate an unused credential ID.");
}
