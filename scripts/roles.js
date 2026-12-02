// Who plays which wallet during the team test session.
// Account indexes refer to the Hardhat test accounts (#0 ... #9) printed by `npm run node`.
module.exports = [
  { index: 0, person: "Aya", role: "Admin / deployer", note: "Deploys the contract, adds and removes issuers, can revoke as admin" },
  { index: 1, person: "Ines", role: "Issuer (University office)", note: "Authorised by the admin at deployment" },
  { index: 2, person: "Aya", role: "Second issuer (Competition office)", note: "Authorised at deployment; later removed to test removeIssuer" },
  { index: 3, person: "Kawther", role: "Student / holder #1", note: "Receives the course certificate and the award" },
  { index: 4, person: "Kawther", role: "Student / holder #2", note: "Second student, used to check that wallets only see their own credentials" },
  { index: 5, person: "Yasmine", role: "Public verifier (employer)", note: "Also acts as the unauthorised 'attacker' wallet" },
];

// Indexes the deploy script authorises as issuers.
module.exports.ISSUER_INDEXES = [1, 2];
