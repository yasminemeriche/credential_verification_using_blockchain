import { BrowserProvider, Contract, getAddress } from "ethers";

import ABI from "../../config/abi.json";
import { CHAIN_ID, CONTRACT_ADDRESS } from "../../config/chain.js";
import {
  ERROR_CODES,
  IssuerServiceError,
  contractRevert,
  toIssuerError
} from "./issuer_errors.js";
import { encodeAddress, encodeBytes32, encodeText } from "./issuer_inputs.js";

/*
  REAL issuer service: MetaMask (EIP-1193) + Ethers.js v6 + CredentialRegistry.

  The contract is the only source of truth:
  - roles come from owner() and authorizedIssuers(account), read every time;
  - lists are rebuilt from the contract's events, but every status shown
    (authorized, revoked) is read again from the contract's current state;
  - a write is reported as confirmed only after its receipt has status 1.
*/

const DEFAULT_LOG_CHUNK = 50_000;
const READ_CONCURRENCY = 8;

const fail = (code, message, options) => new IssuerServiceError(code, message, options);

// Wallet error codes from EIP-1193 and MetaMask.
const USER_REJECTED_CODE = 4001;
const REQUEST_PENDING_CODE = -32002;

function revertReason(error) {
  return (
    error?.reason ??
    error?.revert?.args?.[0] ??
    error?.info?.error?.data?.reason ??
    null
  );
}

// Translates Ethers and wallet errors into the shared error type.
export function toServiceError(error) {
  if (error instanceof IssuerServiceError) return error;

  const nestedCode = error?.info?.error?.code ?? error?.error?.code;
  if (
    error?.code === "ACTION_REJECTED" ||
    error?.code === USER_REJECTED_CODE ||
    nestedCode === USER_REJECTED_CODE
  ) {
    return fail(
      ERROR_CODES.USER_REJECTED,
      "The request was rejected in MetaMask. Nothing was recorded.",
      { cause: error }
    );
  }

  if (error?.code === REQUEST_PENDING_CODE || nestedCode === REQUEST_PENDING_CODE) {
    return fail(
      ERROR_CODES.UNAVAILABLE,
      "MetaMask already has a request waiting. Open MetaMask to answer it.",
      { cause: error }
    );
  }

  if (error?.code === "CALL_EXCEPTION") {
    if (error.receipt) {
      return fail(
        ERROR_CODES.TRANSACTION_FAILED,
        "The transaction was mined but failed. Nothing was recorded.",
        { cause: error }
      );
    }
    const reason = revertReason(error);
    if (reason) return contractRevert(reason, error);
  }

  if (error?.code === "TRANSACTION_REPLACED") {
    return fail(
      ERROR_CODES.TRANSACTION_FAILED,
      "The transaction was replaced or cancelled in the wallet. Check its status in MetaMask.",
      { cause: error }
    );
  }

  if (error?.code === "INVALID_ARGUMENT") {
    return fail(ERROR_CODES.INVALID_INPUT, error.shortMessage ?? error.message, { cause: error });
  }

  if (
    ["NETWORK_ERROR", "SERVER_ERROR", "TIMEOUT"].includes(error?.code) ||
    /ECONNREFUSED|Failed to fetch|could not coalesce|network/i.test(error?.message ?? "")
  ) {
    return fail(
      ERROR_CODES.NETWORK,
      "The blockchain node could not be reached. Check that it is running and that MetaMask uses it.",
      { cause: error }
    );
  }

  return toIssuerError(error);
}

async function mapLimit(items, limit, action) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await action(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function toRecord(raw) {
  return {
    credentialId: raw.credentialId.toLowerCase(),
    studentAddress: raw.studentAddress,
    issuerAddress: raw.issuerAddress,
    documentHash: raw.documentHash.toLowerCase(),
    title: raw.title,
    issuedAt: Number(raw.issuedAt),
    revoked: raw.revoked
  };
}

export function createRealIssuerService({
  ethereum = typeof window !== "undefined" ? window.ethereum : undefined,
  address = CONTRACT_ADDRESS,
  chainId: expectedChainId = CHAIN_ID,
  abi = ABI,
  fromBlock = Number(import.meta.env?.VITE_REGISTRY_DEPLOY_BLOCK ?? 0),
  logChunkSize = DEFAULT_LOG_CHUNK,
  pollingInterval = 1000
} = {}) {
  const contractAddress = getAddress(address);
  const listeners = new Set();

  let provider = null;
  let forgotten = false; // set by disconnect(); MetaMask itself stays authorized
  let lastAccount = null;
  let events = null; // incremental event cache, see scanEvents()

  const resetProvider = () => {
    provider?.destroy();
    provider = null;
    events = null;
  };

  function getProvider() {
    if (!ethereum) {
      throw fail(ERROR_CODES.UNAVAILABLE, "MetaMask is not installed in this browser.");
    }
    if (!provider) {
      // "any": Ethers must not cache the network; MetaMask can switch chains.
      // cacheTimeout -1: always ask for the latest block, otherwise a list
      // refreshed right after a confirmed transaction could miss it.
      provider = new BrowserProvider(ethereum, "any", { pollingInterval, cacheTimeout: -1 });
    }
    return provider;
  }

  const readContract = () => new Contract(contractAddress, abi, getProvider());

  async function guard(action) {
    try {
      return await action();
    } catch (error) {
      throw toServiceError(error);
    }
  }

  const emit = (type) => listeners.forEach((listener) => listener({ type }));

  if (ethereum?.on) {
    ethereum.on("accountsChanged", (accounts) => {
      lastAccount = null;
      if (accounts.length === 0) forgotten = false;
      emit("account");
    });
    ethereum.on("chainChanged", () => {
      resetProvider();
      emit("chain");
    });
    ethereum.on("disconnect", () => {
      resetProvider();
      emit("disconnect");
    });
  }

  async function walletState() {
    const [accounts, chainHex] = await Promise.all([
      ethereum.request({ method: "eth_accounts" }),
      ethereum.request({ method: "eth_chainId" })
    ]);
    return {
      account: accounts?.length ? getAddress(accounts[0]) : null,
      chainId: Number(chainHex)
    };
  }

  // Reads all registry events once, then only the new blocks on later calls.
  // A lower block number than last time means the local chain was restarted.
  async function scanEvents() {
    const p = getProvider();
    const latest = await p.getBlockNumber();

    if (!events || latest < events.toBlock) {
      events = { toBlock: fromBlock - 1, issued: [], issuerOrder: [] };
    }
    if (latest <= events.toBlock) return events;

    const contract = readContract();
    for (let start = events.toBlock + 1; start <= latest; start += logChunkSize) {
      const end = Math.min(start + logChunkSize - 1, latest);
      const logs = await contract.queryFilter("*", start, end);

      for (const log of logs) {
        const name = log.fragment?.name ?? log.eventName;
        if (name === "CredentialIssued") {
          events.issued.push({
            credentialId: log.args.credentialId.toLowerCase(),
            issuerAddress: getAddress(log.args.issuerAddress)
          });
        } else if (name === "IssuerAdded" || name === "IssuerRemoved") {
          const issuer = getAddress(log.args.issuer);
          if (!events.issuerOrder.includes(issuer)) events.issuerOrder.push(issuer);
        }
        // CredentialRevoked needs no bookkeeping: status is read from the contract.
      }
    }

    events.toBlock = latest;
    return events;
  }

  async function readCredential(contract, key) {
    if (!(await contract.credentialExists(key))) return null;
    return toRecord(await contract.getCredential(key));
  }

  // Sends one transaction and reports its progress honestly.
  async function send(method, args, onStatus = () => {}) {
    return guard(async () => {
      if (!ethereum) {
        throw fail(ERROR_CODES.UNAVAILABLE, "MetaMask is not installed in this browser.");
      }

      const wallet = await walletState();
      if (!wallet.account || forgotten) {
        throw fail(ERROR_CODES.NOT_CONNECTED, "Connect MetaMask first.");
      }
      // The account must be the one the dashboard last read and displayed.
      if (wallet.account !== lastAccount) {
        throw fail(
          ERROR_CODES.NOT_CONNECTED,
          "The MetaMask account changed. Review the details again before signing."
        );
      }
      if (wallet.chainId !== expectedChainId) {
        throw fail(
          ERROR_CODES.NETWORK,
          `MetaMask is on chain ${wallet.chainId}; switch to chain ${expectedChainId}.`
        );
      }

      onStatus({ state: "checking" });
      const signer = await getProvider().getSigner(wallet.account);
      const contract = new Contract(contractAddress, abi, signer);

      // Simulate first: a call that would revert never reaches MetaMask.
      await contract[method].staticCall(...args);

      onStatus({ state: "awaiting-signature" });
      const transaction = await contract[method](...args);

      onStatus({ state: "pending", transactionHash: transaction.hash });
      let receipt;
      try {
        receipt = await transaction.wait();
      } catch (error) {
        throw Object.assign(toServiceError(error), { transactionHash: transaction.hash });
      }

      if (!receipt || receipt.status !== 1) {
        throw fail(
          ERROR_CODES.TRANSACTION_FAILED,
          "The transaction was mined but failed. Nothing was recorded."
        );
      }

      const result = { transactionHash: receipt.hash, blockNumber: receipt.blockNumber };
      onStatus({ state: "confirmed", ...result });
      return result;
    });
  }

  return {
    mode: "real",
    hasWallet: Boolean(ethereum),

    // Never opens MetaMask; returns null when no account is shared.
    async getSession() {
      if (!ethereum || forgotten) return null;
      return guard(async () => {
        const wallet = await walletState();
        lastAccount = wallet.account;
        return wallet.account ? wallet : null;
      });
    },

    async connect() {
      return guard(async () => {
        if (!ethereum) {
          throw fail(ERROR_CODES.UNAVAILABLE, "MetaMask is not installed in this browser.");
        }
        await ethereum.request({ method: "eth_requestAccounts" });
        forgotten = false;
        const wallet = await walletState();
        lastAccount = wallet.account;
        return wallet;
      });
    },

    // The dashboard stops using the account. MetaMask keeps its own permission,
    // which the user can remove in MetaMask under "Connected sites".
    async disconnect() {
      forgotten = true;
      lastAccount = null;
      try {
        await ethereum?.request({
          method: "wallet_revokePermissions",
          params: [{ eth_accounts: {} }]
        });
      } catch {
        // Older MetaMask versions do not support revoking; the app still forgets.
      }
      emit("account");
    },

    subscribe(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },

    getContractInfo: () =>
      guard(async () => {
        const code = await getProvider().getCode(contractAddress);
        const info = {
          address: contractAddress,
          chainId: expectedChainId,
          hasCode: code !== "0x",
          owner: null,
          maxTitleBytes: null
        };
        if (!info.hasCode) return info;

        const contract = readContract();
        const [owner, maxTitleBytes] = await Promise.all([
          contract.owner(),
          contract.MAX_TITLE_BYTES()
        ]);
        return { ...info, owner: getAddress(owner), maxTitleBytes: Number(maxTitleBytes) };
      }),

    async getRoles(account) {
      const wallet = encodeAddress(account, "Account");
      return guard(async () => {
        const contract = readContract();
        const [owner, authorized] = await Promise.all([
          contract.owner(),
          contract.authorizedIssuers(wallet)
        ]);
        return { isOwner: getAddress(owner) === wallet, isAuthorizedIssuer: authorized };
      });
    },

    async credentialExists(id) {
      const key = encodeBytes32(id, "Credential ID");
      return guard(() => readContract().credentialExists(key));
    },

    async getCredential(id) {
      const key = encodeBytes32(id, "Credential ID");
      return guard(() => readCredential(readContract(), key));
    },

    async listCredentials({ issuer } = {}) {
      const filterIssuer = issuer ? encodeAddress(issuer, "Issuer") : null;
      return guard(async () => {
        const { issued } = await scanEvents();
        const ids = issued
          .filter((entry) => !filterIssuer || entry.issuerAddress === filterIssuer)
          .map((entry) => entry.credentialId)
          .reverse();

        const contract = readContract();
        const records = await mapLimit(ids, READ_CONCURRENCY, (key) => readCredential(contract, key));
        return records.filter(Boolean);
      });
    },

    listIssuers: () =>
      guard(async () => {
        const { issuerOrder } = await scanEvents();
        const contract = readContract();
        return mapLimit(issuerOrder, READ_CONCURRENCY, async (issuer) => ({
          address: issuer,
          authorized: await contract.authorizedIssuers(issuer)
        }));
      }),

    async issueCredential({ id, student, hash, title }, onStatus) {
      const args = [
        encodeBytes32(id, "Credential ID"),
        encodeAddress(student, "Student address"),
        encodeBytes32(hash, "Document hash"),
        encodeText(title, "Title")
      ];
      return send("issueCredential", args, onStatus);
    },

    async revokeCredential(id, onStatus) {
      return send("revokeCredential", [encodeBytes32(id, "Credential ID")], onStatus);
    },

    async addIssuer(issuerAddress, onStatus) {
      return send("addIssuer", [encodeAddress(issuerAddress, "Issuer address")], onStatus);
    },

    async removeIssuer(issuerAddress, onStatus) {
      return send("removeIssuer", [encodeAddress(issuerAddress, "Issuer address")], onStatus);
    },

    mockControls: null
  };
}
