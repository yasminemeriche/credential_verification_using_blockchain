
const hre = require("hardhat");

async function main() {
  const [owner, issuer] = await hre.ethers.getSigners();

  const contract = await hre.ethers.getContractAt(
    "CredentialRegistry",
    "0x5FbDB2315678afecb367f032d93F642f64180aa3",
    owner
  );

  console.log("Contract owner:", owner.address);
  console.log("Test issuer:", issuer.address);

  const tx = await contract.addIssuer(issuer.address);
  await tx.wait();

  console.log("Test issuer authorized successfully!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
