
import { Contract, JsonRpcProvider } from "ethers";

import ABI from "../config/abi.json";
import {
  RPC_URL,
  CONTRACT_ADDRESS,
  CHAIN_ID
} from "../config/chain.js";

// Connect to the local Hardhat blockchain
const provider = new JsonRpcProvider(RPC_URL);

// Connect to the deployed smart contract (read-only)
const contract = new Contract(
  CONTRACT_ADDRESS,
  ABI,
  provider
);

export async function getRecord(credentialId) {
  try {
    // Check that the frontend is connected to the expected network
    const network = await provider.getNetwork();

    if (Number(network.chainId) !== CHAIN_ID) {
      throw new Error("Wrong blockchain network.");
    }

    // Always check existence before retrieving the record
    const exists = await contract.credentialExists(credentialId);

    if (!exists) {
      return null;
    }

    // Retrieve the credential information
    const credential = await contract.getCredential(credentialId);

    // Return a clean JavaScript object
    return {
      credentialId: credential.credentialId,
      studentAddress: credential.studentAddress,
      issuerAddress: credential.issuerAddress,
      documentHash: credential.documentHash,
      title: credential.title,
      issuedAt: Number(credential.issuedAt),
      revoked: credential.revoked
    };

  } catch (error) {
    console.error("Credential retrieval failed:", error);
    throw error;
  }
}
