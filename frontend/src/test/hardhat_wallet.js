import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { ContractFactory, Interface, JsonRpcProvider, getAddress } from "ethers";

import { RPC_URL } from "../config/chain.js";

/*
  Test helpers for the real issuer adapter.

  createTestWallet() is a minimal EIP-1193 provider (the interface MetaMask
  exposes as window.ethereum). Every request goes to the local Hardhat node, so
  the real adapter, Ethers.js and the deployed contract run unchanged. Only the
  MetaMask user is simulated: choosing an account, switching network,
  rejecting a request, disconnecting.

  Hardhat's built-in accounts are unlocked, so eth_sendTransaction is signed by
  the node. Tests use accounts #10-#15 so that account #0 (the deployer in
  scripts/deploy.js) keeps its nonce and the configured contract address.
*/

// Tests run from frontend/; Hardhat writes its build output to ../artifacts.
const ARTIFACT = resolve(
  process.cwd(),
  "../artifacts/contracts/CredentialRegistry.sol/CredentialRegistry.json"
);

export async function rpc(method, params = []) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
  });
  const body = await response.json();
  if (body.error) {
    throw Object.assign(new Error(body.error.message), {
      code: body.error.code,
      data: body.error.data
    });
  }
  return body.result;
}

export async function isNodeAvailable() {
  try {
    return Number(await rpc("eth_chainId")) === 31337 && existsSync(ARTIFACT);
  } catch {
    return false;
  }
}

export const nodeAvailable = await isNodeAvailable();

if (!nodeAvailable) {
  console.warn(
    "Real-blockchain tests skipped: start `npx hardhat node` and run `npx hardhat compile` first."
  );
}

export async function testAccounts() {
  const all = (await rpc("eth_accounts")).map((address) => getAddress(address));
  return {
    owner: all[10],
    issuer: all[11],
    otherIssuer: all[12],
    removed: all[13],
    stranger: all[14],
    student: all[15]
  };
}

const userRejected = () =>
  Object.assign(new Error("MetaMask Tx Signature: User denied transaction signature."), {
    code: 4001
  });

export function createTestWallet({ account = null, connected = true } = {}) {
  const handlers = new Map();
  let current = account;
  let isConnected = connected && Boolean(account);
  let chainOverride = null;
  const rejectNext = new Set();
  const calls = [];
  let beforeNextSend = null;

  const emit = (event, value) => (handlers.get(event) ?? []).forEach((handler) => handler(value));

  return {
    calls,

    async request({ method, params = [] }) {
      calls.push(method);

      if (rejectNext.has(method)) {
        rejectNext.delete(method);
        throw userRejected();
      }

      switch (method) {
        case "eth_requestAccounts":
          if (!current) throw userRejected();
          isConnected = true;
          return [current.toLowerCase()];
        case "eth_accounts":
          return isConnected && current ? [current.toLowerCase()] : [];
        case "eth_chainId":
          return chainOverride ?? (await rpc("eth_chainId"));
        case "wallet_revokePermissions":
          isConnected = false;
          return null;
        case "eth_sendTransaction":
          if (!isConnected) throw Object.assign(new Error("Unauthorized"), { code: 4100 });
          if (getAddress(params[0].from) !== current) {
            throw new Error("Test wallet: transaction from an account that is not selected.");
          }
          if (beforeNextSend) {
            const hook = beforeNextSend;
            beforeNextSend = null;
            await hook();
          }
          return rpc(method, params);
        default:
          return rpc(method, params);
      }
    },

    on(event, handler) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
    },

    removeListener(event, handler) {
      handlers.set(event, (handlers.get(event) ?? []).filter((item) => item !== handler));
    },

    // --- What a MetaMask user would do ---
    switchAccount(next) {
      current = next;
      emit("accountsChanged", next && isConnected ? [next.toLowerCase()] : []);
    },
    switchChain(chainHex) {
      chainOverride = chainHex;
      emit("chainChanged", chainHex);
    },
    lockWallet() {
      isConnected = false;
      emit("accountsChanged", []);
    },
    rejectNextRequest(method) {
      rejectNext.add(method);
    },
    // Runs after the dashboard's checks, just before the transaction is sent.
    beforeNextSend(hook) {
      beforeNextSend = hook;
    }
  };
}

// Encodes a contract call, for sending raw transactions in tests.
export function encodeCall(method, args) {
  const { abi } = JSON.parse(readFileSync(ARTIFACT, "utf8"));
  return new Interface(abi).encodeFunctionData(method, args);
}

// Deploys a fresh CredentialRegistry owned by `owner` and returns its address.
export async function deployRegistry(owner) {
  const { abi, bytecode } = JSON.parse(readFileSync(ARTIFACT, "utf8"));
  const provider = new JsonRpcProvider(RPC_URL, undefined, { cacheTimeout: -1 });
  const signer = await provider.getSigner(owner);
  const contract = await new ContractFactory(abi, bytecode, signer).deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  provider.destroy();
  return address;
}

// Sends a contract call from an unlocked Hardhat account, outside the adapter.
export async function directCall(address, from, method, args) {
  const { abi } = JSON.parse(readFileSync(ARTIFACT, "utf8"));
  const provider = new JsonRpcProvider(RPC_URL, undefined, { cacheTimeout: -1 });
  const { Contract } = await import("ethers");
  const contract = new Contract(address, abi, await provider.getSigner(from));
  const receipt = await (await contract[method](...args)).wait();
  provider.destroy();
  return receipt;
}
