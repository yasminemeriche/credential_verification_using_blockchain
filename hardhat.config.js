require("@nomicfoundation/hardhat-toolbox");

/** Local test config only. Deployment to Sepolia is done through Remix + MetaMask (no private keys in files). */
module.exports = {
  solidity: "0.8.24",
  paths: {
    sources: "./contracts",
    tests: "./tests",
  },
};
