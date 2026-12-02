require("@nomicfoundation/hardhat-toolbox");

/**
 * Hardhat configuration.
 *
 * - `npx hardhat test` runs the contract tests on Hardhat's in-memory chain.
 * - `npm run node` starts the team's private network (chain ID 31337) on this
 *   laptop, reachable by the other laptops on the same Wi-Fi / hotspot.
 * - `--network lan` sends scripts (deploy, smoke test) to that running node.
 *
 * The accounts come from Hardhat's PUBLIC test mnemonic: they are known to
 * everyone and must only ever be used on this private network. No public
 * testnet or mainnet is configured, and no private key is stored here.
 */
const MNEMONIC = "test test test test test test test test test test test junk";

module.exports = {
  solidity: "0.8.24",
  paths: {
    sources: "./contracts",
    tests: "./tests",
  },
  networks: {
    hardhat: {
      chainId: 31337,
      accounts: { mnemonic: MNEMONIC, count: 10 },
    },
    lan: {
      url: process.env.RPC_URL || "http://127.0.0.1:8545",
      chainId: 31337,
      accounts: { mnemonic: MNEMONIC, count: 10 },
    },
  },
};
