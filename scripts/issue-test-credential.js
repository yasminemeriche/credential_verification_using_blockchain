
const hre = require("hardhat");
const fs = require("fs");
const { keccak256, toUtf8Bytes } = require("ethers");

async function main() {
  // Read the exact PDF file
  const pdfPath =
    "C:/Users/Dell/Downloads/8. DL - Lab 8/DL-Lab8/Lab8-instructions.pdf";

  const pdfBytes = fs.readFileSync(pdfPath);

  // Generate a unique credential ID
  const credentialId = keccak256(
    toUtf8Bytes("LAB8-TEST-CREDENTIAL-001")
  );

  // Calculate the PDF fingerprint
  const documentHash = keccak256(pdfBytes);

  // Use local Hardhat test accounts
  const [owner, issuer, student] = await hre.ethers.getSigners();

  // Connect as the authorized issuer
  const contract = await hre.ethers.getContractAt(
    "CredentialRegistry",
    "0x5FbDB2315678afecb367f032d93F642f64180aa3",
    issuer
  );

  // Issue the credential
  const tx = await contract.issueCredential(
    credentialId,
    student.address,
    documentHash,
    "Test Academic Credential"
  );

  await tx.wait();

  console.log("\nCredential issued successfully!");
  console.log("Credential ID:", credentialId);
  console.log("Document hash:", documentHash);
  console.log("Issuer:", issuer.address);
  console.log("Student:", student.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
