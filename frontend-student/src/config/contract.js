import { BrowserProvider, Contract } from "ethers";

/*
  Deployment settings. The defaults are the same values the verification and
  issuer app uses (frontend/src/config/chain.js), so both apps read the same
  contract. A test in frontend/src/test/student_app.test.js checks they match.
  Override them with VITE_CONTRACT_ADDRESS / VITE_CHAIN_ID in frontend-student/.env.
*/
export const CONTRACT_ADDRESS =
  import.meta.env.VITE_CONTRACT_ADDRESS ||
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

export const EXPECTED_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || 31337);

// Public verification page (served by frontend/, see APP_BASE_URL there).
export const VERIFICATION_BASE_URL =
  import.meta.env.VITE_VERIFICATION_BASE_URL || "http://localhost:5173";

// Read-only functions only: the student app cannot issue or revoke.
export const CONTRACT_ABI = [
  "function getCredentialsByStudent(address student) view returns (bytes32[])",

  "function getCredential(bytes32 id) view returns (tuple(bytes32 credentialId, address studentAddress, address issuerAddress, bytes32 documentHash, string title, uint64 issuedAt, bool revoked))",

  "function credentialExists(bytes32 id) view returns (bool)"
];

// Errors the dashboard explains to the student.
export class StudentAppError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "StudentAppError";
    this.code = code;
  }
}

// Create a connection to the deployed contract, after checking the wallet,
// the network and that the contract really exists at the address.
export async function getCredentialContract({
  ethereum = typeof window !== "undefined" ? window.ethereum : undefined,
  address = CONTRACT_ADDRESS,
  chainId = EXPECTED_CHAIN_ID
} = {}) {
  if (!ethereum) {
    throw new StudentAppError("NO_WALLET", "MetaMask is not installed.");
  }

  if (!address) {
    throw new StudentAppError("NO_ADDRESS", "Contract address has not been configured.");
  }

  // A new provider each time, so a network switch is never hidden by a cache.
  const provider = new BrowserProvider(ethereum);

  const network = await provider.getNetwork();
  if (Number(network.chainId) !== chainId) {
    throw new StudentAppError(
      "WRONG_NETWORK",
      `MetaMask is on chain ${network.chainId}. Switch it to the project network (chain ${chainId}).`
    );
  }

  if ((await provider.getCode(address)) === "0x") {
    throw new StudentAppError(
      "NO_CONTRACT",
      "No credential registry is deployed at the configured address on this network."
    );
  }

  return new Contract(address, CONTRACT_ABI, provider);
}


// color does not bring anything to the context , so we ues gray sacle, but u can do it with color if you want to since the quality will be diffrenet