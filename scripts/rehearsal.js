// Automated dress rehearsal of the team scenario, run against a THROWAWAY in-memory chain
// (it does not touch the shared node). Use it the evening before the session to make sure
// the contract behaves as the scenario expects, and keep the output as test evidence for the report.
//
//   npm run rehearsal
//

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

let passed = 0;
let failed = 0;
const pass = (m) => { passed++; console.log(`  PASS  ${m}`); };
const fail = (m) => { failed++; console.log(`  FAIL  ${m}`); };

// Revert reason without the "VM Exception..." prefix.
function reason(e) {
  const msg = e.shortMessage || e.message || "";
  const m = msg.match(/reason string '([^']*)'/) || msg.match(/reverted with reason "?([^"]*)"?/);
  return m ? m[1] : msg.slice(0, 80);
}

async function expectSuccess(label, fn) {
  try { const tx = await fn(); if (tx && tx.wait) await tx.wait(); pass(label); }
  catch (e) { fail(`${label}  -> reverted: ${e.shortMessage || e.message}`); }
}
async function expectRevert(label, fn) {
  try { const tx = await fn(); if (tx && tx.wait) await tx.wait(); fail(`${label}  -> was NOT rejected`); }
  catch (e) { pass(`${label}  -> rejected: "${reason(e)}"`); }
}

async function main() {
  const { ethers } = hre;
  const contractName = "CredentialRegistry";
  const [aya, ines, compOffice, kawther, student2, yasmine] = await ethers.getSigners();

  const pdf = (f) => fs.readFileSync(path.join(__dirname, "..", "sample-pdfs", f));
  const H_CERT = ethers.keccak256(pdf("certificate_original.pdf"));
  const H_CERT_MOD = ethers.keccak256(pdf("certificate_modified.pdf"));
  const H_AWARD = ethers.keccak256(pdf("award_original.pdf"));
  const ID_CERT = ethers.id("CERT-2026-001");
  const ID_AWARD = ethers.id("AWARD-2026-001");
  const ID_UNKNOWN = ethers.id("CERT-2026-999");
  const ID_LATE = ethers.id("CERT-2026-002");

  const C = await (await ethers.getContractFactory(contractName, aya)).deploy();
  await C.waitForDeployment();
  console.log(`\nRehearsal on in-memory chain, ${contractName} at ${await C.getAddress()}\n`);

  console.log("Act 1 - Setup and access control");
  await expectRevert("Admin (not added as issuer) tries to issue",
    () => C.connect(aya).issueCredential(ethers.id("ADMIN-1"), kawther.address, H_CERT, "Admin issue"));
  await expectSuccess("Admin authorises Ines as issuer", () => C.connect(aya).addIssuer(ines.address));
  await expectSuccess("Admin authorises the competition office as issuer", () => C.connect(aya).addIssuer(compOffice.address));
  await expectRevert("Kawther (student) tries addIssuer(herself)", () => C.connect(kawther).addIssuer(kawther.address));
  await expectRevert("Yasmine (not an issuer) tries to issue a credential",
    () => C.connect(yasmine).issueCredential(ethers.id("FAKE-1"), yasmine.address, H_CERT, "Fake diploma"));

  console.log("\nAct 2 - Issuance");
  await expectRevert("Ines issues with zero holder address",
    () => C.connect(ines).issueCredential(ethers.id("BAD-1"), ethers.ZeroAddress, H_CERT, "Bad input"));
  await expectRevert("Ines issues with zero document hash",
    () => C.connect(ines).issueCredential(ethers.id("BAD-2"), kawther.address, ethers.ZeroHash, "Bad input"));
  await expectSuccess("Ines issues the course certificate to Kawther",
    () => C.connect(ines).issueCredential(ID_CERT, kawther.address, H_CERT, "Blockchain Module - Course Completion"));
  await expectRevert("Ines re-issues the same credential ID (duplicate)",
    () => C.connect(ines).issueCredential(ID_CERT, kawther.address, H_CERT_MOD, "Duplicate"));
  await expectSuccess("Competition office issues an award to Kawther",
    () => C.connect(compOffice).issueCredential(ID_AWARD, kawther.address, H_AWARD, "Hackathon 2026 - 1st Place"));

  console.log("\nAct 3 - Student view");
  const ids = await C.getCredentialsByStudent(kawther.address);
  ids.length === 2 ? pass("Kawther's wallet lists 2 credentials") : fail(`Kawther's wallet lists ${ids.length} credentials, expected 2`);
  const ids2 = await C.getCredentialsByStudent(student2.address);
  ids2.length === 0 ? pass("Second student's wallet lists 0 credentials") : fail(`Second student lists ${ids2.length}`);

  console.log("\nAct 4 - Verification");
  const rec = await C.getCredential(ID_CERT);
  const recHash = rec.documentHash ?? rec[3];
  const recIssuer = rec.issuerAddress ?? rec[2];
  const recRevoked = rec.revoked ?? rec[6];
  recHash === H_CERT ? pass("Original PDF hash matches the on-chain hash -> VALID") : fail("Original PDF hash does not match");
  H_CERT_MOD !== recHash ? pass("Modified PDF hash differs -> MODIFIED") : fail("Modified PDF hash matched (?)");
  recIssuer === ines.address ? pass("Record shows Ines as issuer") : fail(`Issuer is ${recIssuer}`);
  recRevoked === false ? pass("Record is not revoked") : fail("Record is revoked already");
  try {
    const u = await C.getCredential(ID_UNKNOWN);
    const issuer = u.issuerAddress ?? u[2];
    issuer === ethers.ZeroAddress ? pass("Unknown ID returns an empty record -> NOT FOUND") : fail("Unknown ID returned data");
  } catch {
    pass("Unknown ID reverts -> NOT FOUND");
  }

  console.log("\nAct 5 - Revocation");
  await expectRevert("Kawther (holder) tries to revoke her own certificate", () => C.connect(kawther).revokeCredential(ID_CERT));
  await expectRevert("Yasmine (verifier) tries to revoke", () => C.connect(yasmine).revokeCredential(ID_CERT));
  await expectRevert("Revoke an ID that does not exist", () => C.connect(ines).revokeCredential(ID_UNKNOWN));
  await expectSuccess("Ines revokes the course certificate", () => C.connect(ines).revokeCredential(ID_CERT));
  const after = await C.getCredential(ID_CERT);
  (after.revoked ?? after[6]) === true ? pass("Record now shows REVOKED") : fail("Record not marked revoked");
  (after.documentHash ?? after[3]) === H_CERT ? pass("Original hash is preserved after revocation (no deletion)") : fail("Hash changed after revocation");
  await expectRevert("Ines revokes the same credential a second time", () => C.connect(ines).revokeCredential(ID_CERT));

  console.log("\nAct 6 - Issuer removal");
  await expectRevert("Ines tries removeIssuer(competition office)", () => C.connect(ines).removeIssuer(compOffice.address));
  await expectSuccess("Admin removes the competition office", () => C.connect(aya).removeIssuer(compOffice.address));
  await expectRevert("Removed issuer tries to issue a new credential",
    () => C.connect(compOffice).issueCredential(ID_LATE, kawther.address, H_CERT, "Late issue"));
  await expectRevert("Removed issuer tries to revoke the award it issued earlier",
    () => C.connect(compOffice).revokeCredential(ID_AWARD));
  const award = await C.getCredential(ID_AWARD);
  (award.revoked ?? award[6]) === false
    ? pass("Award issued before the removal is still valid (history kept)")
    : fail("Award was affected by the issuer removal");

  await expectSuccess("Admin revokes the award (admin override)", () => C.connect(aya).revokeCredential(ID_AWARD));

  console.log(`\nResult: ${passed} passed, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
