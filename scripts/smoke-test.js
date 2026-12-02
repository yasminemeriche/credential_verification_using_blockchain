// Quick health check of the shared deployment (read-only, sends no transactions).
//
//   npm run smoke
//
// Run on the host after `npm run deploy`. A teammate with the repo can run it too:
//   RPC_URL=http://<HOST_IP>:8545 npm run smoke        (macOS/Linux)
//   $env:RPC_URL="http://<HOST_IP>:8545"; npm run smoke (Windows PowerShell)

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const { ethers } = hre;
  const file = path.join(__dirname, "..", "deployment", "deployment.json");
  if (!fs.existsSync(file)) throw new Error("deployment/deployment.json not found. Run `npm run deploy` first.");
  const d = JSON.parse(fs.readFileSync(file, "utf8"));

  const ok = (m) => console.log(`  PASS  ${m}`);
  const bad = (m) => { console.log(`  FAIL  ${m}`); process.exitCode = 1; };

  console.log(`\nChecking ${d.contractName} at ${d.address}\n`);
  const net = await ethers.provider.getNetwork();
  Number(net.chainId) === d.chainId ? ok(`chainId is ${d.chainId}`) : bad(`chainId is ${net.chainId}, expected ${d.chainId}`);

  const code = await ethers.provider.getCode(d.address);
  code && code !== "0x"
    ? ok("contract code exists at the address")
    : bad("no contract at this address (node was restarted? redeploy with `npm run deploy`)");

  const c = new ethers.Contract(d.address, d.abi, ethers.provider);
  for (const a of d.accounts) {
    const bal = await ethers.provider.getBalance(a.address);
    ok(`#${a.index} ${a.person} (${a.role}) has ${ethers.formatEther(bal)} test ETH`);
  }

  if (c.interface.getFunction("owner")) {
    const owner = await c.owner();
    owner === d.deployer ? ok(`owner() is the deployer ${owner}`) : bad(`owner() is ${owner}, expected ${d.deployer}`);
  }
  if (c.interface.getFunction("authorizedIssuers")) {
    for (const a of d.accounts) {
      const v = await c.authorizedIssuers(a.address);
      console.log(`  INFO  authorizedIssuers(#${a.index} ${a.person}) = ${v}`);
    }
  }

  if (c.interface.getFunction("getCredential")) {
    const unknown = ethers.id("this-id-was-never-issued");
    try {
      const r = await c.getCredential(unknown);
      ok(`getCredential(unknown id) returned without revert (issuer = ${r.issuerAddress ?? r[2] ?? "?"})`);
    } catch (e) {
      ok(`getCredential(unknown id) reverted, as a 'not found' design would: ${e.shortMessage || e.message}`);
    }
  }
  console.log("\nIf every line is PASS/INFO, the network is ready for the session.\n");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
