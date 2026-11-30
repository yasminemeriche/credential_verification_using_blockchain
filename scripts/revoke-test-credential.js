
const hre = require("hardhat");

async function main() {
  const credentialId = "0x1604c52903873f0bb2a0924ae289e50a1e7d44471c3bbb5f51e99ce6264cffcb";

  const [owner] = await hre.ethers.getSigners();

  const contract = await hre.ethers.getContractAt(
    "CredentialRegistry",
    "0x5FbDB2315678afecb367f032d93F642f64180aa3",
    owner
  );

  const tx = await contract.revokeCredential(credentialId);
  await tx.wait();

  console.log("Credential revoked successfully!");
  console.log("Credential ID:", credentialId);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
