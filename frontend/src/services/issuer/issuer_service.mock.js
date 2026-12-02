import {
  ZeroAddress,
  ZeroHash,
  dataSlice,
  getAddress,
  id as keccakText,
  toUtf8Bytes
} from "ethers";

import { CHAIN_ID } from "../../config/chain.js";
import {
  ERROR_CODES,
  IssuerServiceError,
  contractRevert
} from "./issuer_errors.js";
import {
  encodeAddress,
  encodeBytes32,
  encodeText,
  invalidInput
} from "./issuer_inputs.js";

/*
  MOCK issuer service. Nothing here contacts a blockchain. Data lives in memory
  and is lost when the page is refreshed.

  The rules, their order and their messages copy contracts/CredentialRegistry.sol.
*/

const MAX_TITLE_BYTES = 100;

// Stable fake values: the same on every run, and nobody holds their keys.
const mockAddress = (name) =>
  getAddress(dataSlice(keccakText(`issuer-mock:address:${name}`), 12));
const mockId = (name) => keccakText(`issuer-mock:credential:${name}`);
const mockHash = (name) => keccakText(`issuer-mock:document:${name}`);

export const MOCK_ADDRESSES = {
  owner: mockAddress("owner"),
  issuer: mockAddress("issuer"),
  otherIssuer: mockAddress("other-issuer"),
  removed: mockAddress("removed-issuer"),
  stranger: mockAddress("stranger"),
  dual: mockAddress("owner-issuer"),
  dualIssuer: mockAddress("dual-second-issuer"),
  student: mockAddress("student-1")
};

const A = MOCK_ADDRESSES;
const students = [1, 2, 3, 4].map((n) => mockAddress(`student-${n}`));

// A contract has exactly one owner that never changes. The "owner and issuer"
// wallet therefore lives in its own, second mock deployment.
export const MOCK_IDENTITIES = [
  {
    key: "owner",
    label: "Owner only",
    hint: "Manages issuers and can revoke any credential. Cannot issue.",
    address: A.owner,
    deployment: "A"
  },
  {
    key: "issuer",
    label: "Authorized issuer",
    hint: "Issues credentials and revokes its own.",
    address: A.issuer,
    deployment: "A"
  },
  {
    key: "otherIssuer",
    label: "Second authorized issuer",
    hint: "Another issuer. Cannot revoke the first issuer's credentials.",
    address: A.otherIssuer,
    deployment: "A"
  },
  {
    key: "dual",
    label: "Owner and issuer",
    hint: "Both roles. Uses the separate mock deployment B.",
    address: A.dual,
    deployment: "B"
  },
  {
    key: "removed",
    label: "Removed issuer",
    hint: "Issued credentials earlier; no longer authorized.",
    address: A.removed,
    deployment: "A"
  },
  {
    key: "stranger",
    label: "Unauthorized wallet",
    hint: "Never authorized.",
    address: A.stranger,
    deployment: "A"
  }
];

export const MOCK_SCENARIOS = [
  { key: "normal", label: "Normal" },
  { key: "reject", label: "Next: wallet rejects" },
  { key: "fail", label: "Next: transaction fails" },
  { key: "offline", label: "Network offline" }
];

// Seed rows: [name, issuer, student index, title, issued at (UTC), revoked]
const SEED_A = [
  ["a1", A.removed, 0, "Introduction to Databases", "2026-09-14T09:20:00Z", false],
  ["a2", A.removed, 1, "Discrete Mathematics", "2026-09-15T13:05:00Z", true],
  ["a3", A.issuer, 0, "Machine Learning Course", "2026-10-06T08:45:00Z", false],
  ["a4", A.otherIssuer, 2, "Operating Systems", "2026-10-09T10:30:00Z", false],
  ["a5", A.issuer, 1, "Python Programming Course", "2026-10-21T14:10:00Z", false],
  ["a6", A.issuer, 2, "Linear Algebra", "2026-11-03T09:00:00Z", true],
  ["a7", A.otherIssuer, 3, "Computer Networks", "2026-11-10T11:25:00Z", true],
  ["a8", A.issuer, 3, "Blockchain Fundamentals", "2026-11-18T15:40:00Z", false],
  ["a9", A.otherIssuer, 0, "Théorie des graphes", "2026-11-20T08:15:00Z", false],
  ["a10", A.issuer, 0, "Deep Learning Course", "2026-11-24T12:00:00Z", false]
];

const SEED_B = [
  ["b1", A.dual, 1, "Cryptography", "2026-10-12T09:30:00Z", false],
  ["b2", A.dualIssuer, 2, "Software Engineering", "2026-10-30T10:00:00Z", false],
  ["b3", A.dual, 3, "Distributed Systems", "2026-11-16T14:20:00Z", true]
];

function buildDeployment(key, owner, issuers, seed) {
  const credentials = new Map();

  seed.forEach(([name, issuer, student, title, issued, revoked]) => {
    const credentialId = mockId(name);
    credentials.set(credentialId, {
      credentialId,
      studentAddress: students[student],
      issuerAddress: issuer,
      documentHash: mockHash(name),
      title,
      issuedAt: Date.parse(issued) / 1000,
      revoked
    });
  });

  return {
    key,
    address: mockAddress(`contract-${key}`),
    owner,
    issuers: new Map(issuers),
    credentials,
    blockNumber: 100 + seed.length
  };
}

function buildState() {
  return {
    A: buildDeployment(
      "A",
      A.owner,
      [
        [A.issuer, true],
        [A.otherIssuer, true],
        [A.removed, false]
      ],
      SEED_A
    ),
    B: buildDeployment(
      "B",
      A.dual,
      [
        [A.dual, true],
        [A.dualIssuer, true]
      ],
      SEED_B
    )
  };
}

function requireThat(condition, reason) {
  if (!condition) throw contractRevert(reason);
}

const wait = (ms) =>
  ms > 0
    ? new Promise((resolve) => setTimeout(resolve, ms))
    : Promise.resolve();

export function createMockIssuerService({
  readDelay = 120,
  mineDelay = 1400,
  now = () => Math.floor(Date.now() / 1000)
} = {}) {
  let deployments = buildState();
  let identity = null;
  let scenario = "normal";
  let confirmHandler = null;
  let transactionCount = 0;

  const listeners = new Set();
  const controlListeners = new Set();

  const emit = (type) => listeners.forEach((listener) => listener({ type }));
  const emitControls = () => controlListeners.forEach((listener) => listener());

  // Before connecting, reads use deployment A.
  const current = () => deployments[identity?.deployment ?? "A"];

  function assertOnline() {
    if (scenario === "offline") {
      throw new IssuerServiceError(
        ERROR_CODES.NETWORK,
        "The network could not be reached (simulated)."
      );
    }
  }

  async function read(action) {
    await wait(readDelay);
    assertOnline();
    return action(current());
  }

  function takeOneTimeScenario() {
    const taken = scenario;
    if (taken === "reject" || taken === "fail") {
      scenario = "normal";
      emitControls();
    }
    return taken;
  }

  // Runs one simulated transaction. `check` applies the contract rules twice,
  // like a gas estimate followed by the actual execution.
  async function send({ method, details, check, apply }, onStatus = () => {}) {
    if (!identity) {
      throw new IssuerServiceError(
        ERROR_CODES.NOT_CONNECTED,
        "Connect a wallet first."
      );
    }

    const sender = identity.address;
    const contract = current();

    onStatus({ state: "checking" });
    await wait(readDelay);
    assertOnline();
    check(contract, sender);

    onStatus({ state: "awaiting-signature" });
    const outcome = takeOneTimeScenario();
    const approved =
      outcome !== "reject" &&
      (confirmHandler
        ? await confirmHandler({ method, details, from: sender })
        : true);

    if (!approved) {
      throw new IssuerServiceError(
        ERROR_CODES.USER_REJECTED,
        "The request was rejected in the wallet. Nothing was recorded."
      );
    }

    transactionCount += 1;
    // Deliberately not a 0x hash: it must not look like a real transaction.
    const transactionHash = `mock-tx-${String(transactionCount).padStart(4, "0")}`;

    onStatus({ state: "pending", transactionHash });
    await wait(mineDelay);

    if (outcome === "fail") {
      throw new IssuerServiceError(
        ERROR_CODES.TRANSACTION_FAILED,
        "The transaction failed after it was submitted (simulated). Nothing was recorded."
      );
    }

    check(contract, sender);
    contract.blockNumber += 1;
    apply(contract, sender);

    const receipt = { transactionHash, blockNumber: contract.blockNumber };
    onStatus({ state: "confirmed", ...receipt });
    return receipt;
  }

  const isAuthorized = (contract, address) =>
    contract.issuers.get(address) === true;

  const requireOwner = (contract, sender) =>
    requireThat(
      sender === contract.owner,
      "Only the contract admin can do this"
    );

  function setIdentity(next) {
    identity = next;
    emit("account");
    emitControls();
  }

  return {
    mode: "mock",
    hasWallet: true,

    async getSession() {
      return identity ? { account: identity.address, chainId: CHAIN_ID } : null;
    },

    async connect() {
      if (!identity) {
        setIdentity(MOCK_IDENTITIES.find((item) => item.key === "issuer"));
      }
      return { account: identity.address, chainId: CHAIN_ID };
    },

    async disconnect() {
      setIdentity(null);
    },

    subscribe(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    getContractInfo: () =>
      read((contract) => ({
        address: contract.address,
        chainId: CHAIN_ID,
        hasCode: true,
        owner: contract.owner,
        maxTitleBytes: MAX_TITLE_BYTES
      })),

    async getRoles(account) {
      const address = encodeAddress(account, "Account");
      return read((contract) => ({
        isOwner: address === contract.owner,
        isAuthorizedIssuer: isAuthorized(contract, address)
      }));
    },

    async credentialExists(credentialId) {
      const key = encodeBytes32(credentialId, "Credential ID");
      return read((contract) => contract.credentials.has(key));
    },

    async getCredential(credentialId) {
      const key = encodeBytes32(credentialId, "Credential ID");
      return read((contract) => {
        const record = contract.credentials.get(key);
        return record ? { ...record } : null;
      });
    },

    async listCredentials({ issuer } = {}) {
      const address = issuer ? encodeAddress(issuer, "Issuer") : null;
      return read((contract) =>
        [...contract.credentials.values()]
          .filter((record) => !address || record.issuerAddress === address)
          .map((record) => ({ ...record }))
          .reverse()
      );
    },

    listIssuers: () =>
      read((contract) =>
        [...contract.issuers].map(([address, authorized]) => ({
          address,
          authorized
        }))
      ),

    async issueCredential({ id, student, hash, title }, onStatus) {
      const key = encodeBytes32(id, "Credential ID");
      const holder = encodeAddress(student, "Student address");
      const documentHash = encodeBytes32(hash, "Document hash");
      const text = encodeText(title, "Title");

      return send(
        {
          method: "issueCredential",
          details: { id: key, student: holder, hash: documentHash, title: text },
          check(contract, sender) {
            requireThat(
              isAuthorized(contract, sender),
              "Caller is not an authorized issuer"
            );
            requireThat(key !== ZeroHash, "Credential ID cannot be zero");
            requireThat(
              !contract.credentials.has(key),
              "Credential ID has already been used"
            );
            requireThat(
              holder !== ZeroAddress,
              "Student address cannot be zero"
            );
            requireThat(
              documentHash !== ZeroHash,
              "Document hash cannot be zero"
            );
            const titleBytes = toUtf8Bytes(text).length;
            requireThat(titleBytes > 0, "Title cannot be empty");
            requireThat(
              titleBytes <= MAX_TITLE_BYTES,
              "Title must be at most 100 bytes"
            );
          },
          apply(contract, sender) {
            contract.credentials.set(key, {
              credentialId: key,
              studentAddress: holder,
              issuerAddress: sender,
              documentHash,
              title: text,
              issuedAt: now(),
              revoked: false
            });
          }
        },
        onStatus
      );
    },

    async revokeCredential(credentialId, onStatus) {
      const key = encodeBytes32(credentialId, "Credential ID");

      return send(
        {
          method: "revokeCredential",
          details: { id: key },
          check(contract, sender) {
            const record = contract.credentials.get(key);
            requireThat(record, "Credential does not exist");
            requireThat(
              sender === contract.owner ||
                (sender === record.issuerAddress &&
                  isAuthorized(contract, sender)),
              "Only the original issuer or admin can revoke"
            );
            requireThat(!record.revoked, "Credential is already revoked");
          },
          apply(contract) {
            contract.credentials.get(key).revoked = true;
          }
        },
        onStatus
      );
    },

    async addIssuer(address, onStatus) {
      const issuer = encodeAddress(address, "Issuer address");

      return send(
        {
          method: "addIssuer",
          details: { issuer },
          check(contract, sender) {
            requireOwner(contract, sender);
            requireThat(
              issuer !== ZeroAddress,
              "Issuer address cannot be zero"
            );
            requireThat(
              !isAuthorized(contract, issuer),
              "Issuer is already authorized"
            );
          },
          apply(contract) {
            contract.issuers.set(issuer, true);
          }
        },
        onStatus
      );
    },

    async removeIssuer(address, onStatus) {
      const issuer = encodeAddress(address, "Issuer address");

      return send(
        {
          method: "removeIssuer",
          details: { issuer },
          check(contract, sender) {
            requireOwner(contract, sender);
            requireThat(
              issuer !== ZeroAddress,
              "Issuer address cannot be zero"
            );
            requireThat(
              isAuthorized(contract, issuer),
              "Issuer is not authorized"
            );
          },
          apply(contract) {
            contract.issuers.set(issuer, false);
          }
        },
        onStatus
      );
    },

    // Only the mock has these. The real adapter sets mockControls to null.
    mockControls: {
      identities: MOCK_IDENTITIES,
      scenarios: MOCK_SCENARIOS,

      getState: () => ({
        identityKey: identity?.key ?? "",
        deployment: current().key,
        scenario
      }),

      subscribe(callback) {
        controlListeners.add(callback);
        return () => controlListeners.delete(callback);
      },

      selectIdentity(key) {
        const next = MOCK_IDENTITIES.find((item) => item.key === key);
        if (!next) throw invalidInput(`Unknown mock identity: ${key}`);
        setIdentity(next);
      },

      setScenario(key) {
        if (!MOCK_SCENARIOS.some((item) => item.key === key)) {
          throw invalidInput(`Unknown mock scenario: ${key}`);
        }
        const networkChanged = (key === "offline") !== (scenario === "offline");
        scenario = key;
        emitControls();
        if (networkChanged) emit("network");
      },

      // Shows a simulated wallet prompt. Without one, requests are approved.
      setConfirmHandler(handler) {
        confirmHandler = handler;
      },

      reset() {
        deployments = buildState();
        scenario = "normal";
        emitControls();
        emit("data");
      }
    }
  };
}
