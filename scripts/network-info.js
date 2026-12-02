// Prints everything teammates need to connect, and checks that the node is answering.
//
//   npm run info
//
// Run it on the host laptop AFTER `npm run node` is running in another terminal.

const { ethers } = require("ethers");
const roles = require("./roles");
const { lanAddresses, primaryLanIp } = require("./lan");

const MNEMONIC = "test test test test test test test test test test test junk";

async function rpc(url, method, params = []) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message);
  return json.result;
}

async function main() {
  const ip = primaryLanIp();
  const url = `http://${ip}:8545`;

  console.log("\nLAN addresses of this laptop:");
  for (const a of lanAddresses()) console.log(`  ${a.address.padEnd(16)} (${a.name})`);
  if (lanAddresses().length > 1) {
    console.log("  -> If the one below is wrong, rerun with HOST_IP=<the Wi-Fi/hotspot address>.");
  }

  try {
    const chainId = parseInt(await rpc(url, "eth_chainId"), 16);
    const block = parseInt(await rpc(url, "eth_blockNumber"), 16);
    console.log(`\nNode reachable at ${url}  (chainId ${chainId}, block ${block})`);
  } catch (e) {
    console.log(`\nCould NOT reach the node at ${url}: ${e.message}`);
    console.log("  Is `npm run node` running? Is the firewall allowing port 8545?");
  }

  console.log("\n=========== MetaMask settings for every teammate ===========");
  console.log(`  Network name     : Team Local`);
  console.log(`  RPC URL          : ${url}`);
  console.log(`  Chain ID         : 31337`);
  console.log(`  Currency symbol  : ETH`);
  console.log("\n=========== Wallet to import (MetaMask > Add account > Private key) ===========");
  for (const r of roles) {
    const w = ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${r.index}`);
    console.log(`  #${r.index} ${r.person.padEnd(8)} ${r.role}`);
    console.log(`      address : ${w.address}`);
    console.log(`      key     : ${w.privateKey}`);
  }
  console.log("\nThese are public Hardhat TEST keys. Only use them on this local network.\n");
}

main();
