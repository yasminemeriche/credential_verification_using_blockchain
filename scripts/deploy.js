// Deploys CredentialRegistry to the team's private network, authorises the
// issuer wallets, and writes deployment/deployment.json.
//
//   npm run node      (terminal 1, keep open)
//   npm run deploy    (terminal 2)
//
// Optional: HOST_IP=192.168.x.x npm run deploy   to force the LAN IP shown to the team.

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const roles = require("./roles");
const { primaryLanIp } = require("./lan");

const ROOT = path.join(__dirname, "..");

// The address both front-ends are configured with (frontend/src/config/chain.js).
function frontendContractAddress() {
  try {
    const src = fs.readFileSync(path.join(ROOT, "frontend", "src", "config", "chain.js"), "utf8");
    const m = src.match(/CONTRACT_ADDRESS\s*=\s*"(0x[0-9a-fA-F]{40})"/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function warnIfMockMode() {
  const checks = [
    ["frontend/.env", "VITE_ISSUER_SERVICE", "mock"],
    ["frontend-student/.env", "VITE_STUDENT_SERVICE", "mock"],
  ];
  for (const [file, key, bad] of checks) {
    const p = path.join(ROOT, file);
    if (!fs.existsSync(p)) continue;
    const line = fs.readFileSync(p, "utf8").split(/\r?\n/).find((l) => l.trim().startsWith(`${key}=`));
    if (line && line.split("=")[1].trim() === bad) {
      console.log(`  WARNING: ${file} sets ${key}=mock, so that app will show simulated data. Ask its owner before the session.`);
    }
  }
}

async function main() {
  const { ethers, network } = hre;
  const signers = await ethers.getSigners();
  const admin = signers[0];
  const chain = await ethers.provider.getNetwork();

  console.log(`\nNetwork: ${network.name} (chain ID ${chain.chainId})`);
  console.log(`Admin / deployer: ${admin.address}`);

  const Factory = await ethers.getContractFactory("CredentialRegistry", admin);
  const registry = await Factory.deploy();
  const deployTx = registry.deploymentTransaction();
  const receipt = await deployTx.wait();
  const address = await registry.getAddress();
  console.log(`\nCredentialRegistry deployed to: ${address}`);
  console.log(`  transaction ${deployTx.hash} (block ${receipt.blockNumber})`);

  // The contract does not make the deployer an issuer, so authorise the issuers explicitly.
  for (const i of roles.ISSUER_INDEXES) {
    const tx = await registry.connect(admin).addIssuer(signers[i].address);
    await tx.wait();
    const r = roles.find((x) => x.index === i);
    console.log(`  issuer authorised: #${i} ${signers[i].address} (${r.person}, ${r.role})`);
  }

  const ip = primaryLanIp();
  const artifact = await hre.artifacts.readArtifact("CredentialRegistry");
  const deployment = {
    network: "team-local",
    chainId: Number(chain.chainId),
    rpcUrl: `http://${ip}:8545`,
    issuerAndVerifyApp: `http://${ip}:5173`,
    studentApp: `http://${ip}:5174`,
    contractName: "CredentialRegistry",
    address,
    deployer: admin.address,
    deploymentTx: deployTx.hash,
    deploymentBlock: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
    accounts: roles.map((r) => ({ ...r, address: signers[r.index].address })),
    abi: artifact.abi,
  };
  const outDir = path.join(ROOT, "deployment");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "deployment.json"), JSON.stringify(deployment, null, 2));
  console.log("\nWrote deployment/deployment.json");

  // Both front-ends have the address built in; make sure it is the one just deployed.
  const configured = frontendContractAddress();
  if (configured && configured.toLowerCase() !== address.toLowerCase()) {
    console.log(`\n  WARNING: the front-ends expect ${configured}, but the contract is at ${address}.`);
    console.log("  Stop the node, start it again (npm run node) and run this deploy only once,");
    console.log("  so account #0 deploys first on a fresh chain and gets the expected address.");
  } else if (configured) {
    console.log("  Front-end config matches the deployed address.");
  }
  warnIfMockMode();

  console.log("\n================ SHARE THIS WITH THE TEAM ================");
  console.log(`  MetaMask RPC URL   : ${deployment.rpcUrl}`);
  console.log(`  Chain ID           : ${deployment.chainId}`);
  console.log("  Currency symbol    : ETH (test only, no value)");
  console.log(`  Contract address   : ${address}`);
  console.log(`  Issuer dashboard   : ${deployment.issuerAndVerifyApp}/issuer`);
  console.log(`  Verification page  : ${deployment.issuerAndVerifyApp}/verify`);
  console.log(`  Student dashboard  : ${deployment.studentApp}`);
  console.log("  Wallets:");
  for (const a of deployment.accounts) {
    console.log(`    #${a.index}  ${a.address}  ${a.person.padEnd(8)} ${a.role}`);
  }
  console.log("  Private keys: run `npm run info`.");
  console.log("===========================================================\n");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
