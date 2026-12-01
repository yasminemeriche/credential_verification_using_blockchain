
import { BrowserProvider, Contract } from "ethers";

// Contract address supplied by Aya after deployment.
export const CONTRACT_ADDRESS =
  import.meta.env.VITE_CONTRACT_ADDRESS;

// Network ID selected for the team deployment.
export const EXPECTED_CHAIN_ID = Number(
  import.meta.env.VITE_CHAIN_ID || 31337
);

// Only the functions needed by the student dashboard.
export const CONTRACT_ABI = [
  "function getCredentialsByStudent(address student) view returns (bytes32[])",

  "function getCredential(bytes32 id) view returns (tuple(bytes32 credentialId, address studentAddress, address issuerAddress, bytes32 documentHash, string title, uint64 issuedAt, bool revoked))",

  "function credentialExists(bytes32 id) view returns (bool)"
];

// Create a connection to the deployed contract.
export async function getCredentialContract() {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed.");
  }

  if (!CONTRACT_ADDRESS) {
    throw new Error("Contract address has not been configured.");
  }

  // Connect Ethers to MetaMask.
  const provider = new BrowserProvider(window.ethereum);

  // Check that MetaMask uses the correct blockchain.
  const network = await provider.getNetwork();

  if (Number(network.chainId) !== EXPECTED_CHAIN_ID) {
    throw new Error("Please switch MetaMask to the project network.");
  }

  // Create a contract instance for reading blockchain records.
  return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
}


// color does not bring anything to the context , so we ues gray sacle, but u can do it with color if you want to since the quality will be diffrenet