# Joining Aya's local blockchain

Host IP: **10.14.222.43**. If Aya says her IP changed (for example on the phone hotspot), use the new one everywhere below.

You need **Node.js 18+** and **MetaMask**. Nothing else needs installing.

## Files in this package

| File | Who needs it | Put it |
|---|---|---|
| `forward-rpc.js` | everyone | your project's `scripts/` folder (or anywhere) |
| `sample-pdfs/certificate_original.pdf` | Ines, Yasmine | anywhere, **never open and re-save it** |
| `sample-pdfs/certificate_modified.pdf` | Yasmine | same |
| `sample-pdfs/award_original.pdf` | Aya, Yasmine | same |

## Step 1: check that you can reach Aya's node

Linux / macOS:

```bash
curl -s -X POST http://10.14.222.43:8545 -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
```

Windows PowerShell:

```powershell
Invoke-RestMethod -Uri http://10.14.222.43:8545 -Method Post -ContentType "application/json" -Body '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
```

It must answer `0x7a69`. If it hangs: are you on the same Wi-Fi as Aya? If yes, the Wi-Fi blocks laptops from talking to each other, so we use a phone hotspot.

## Step 2: start the forwarder (terminal 1, keep it open)

From your project root, if you put the file in `scripts/`:

```bash
node scripts/forward-rpc.js 10.14.222.43
```

or from the folder where you saved it:

```bash
node forward-rpc.js 10.14.222.43
```

It must print: `Shared node reached (chain ID 31337). Keep this terminal open.`

If it says port 8545 is in use, stop any Hardhat node running on your laptop first.

## Step 3: MetaMask

Use a **separate browser profile** with only these test accounts, since we're recording a video.

1. Network menu → **Add a custom network**:
   * Network name: `Team Local`
   * RPC URL: `http://10.14.222.43:8545`
   * Chain ID: `31337`
   * Currency symbol: `ETH`

   Ignore the chain-ID warning.
2. Add account → **Import private key**, and paste your key from the table below. Rename the account (for example "Ines - Issuer"). You should see 10,000 ETH; it is test ETH with no value.

| Who | Account | Address | Private key (public Hardhat TEST key, local use only) |
|---|---|---|---|
| Ines | #1 issuer | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` |
| Kawther | #3 student 1 | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` | `0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6` |
| Kawther | #4 student 2 (empty) | `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` | `0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a` |
| Yasmine | #5 verifier / unauthorised | `0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc` | `0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba` |
| (Aya) | #0 admin | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | (Aya only) |
| (Aya) | #2 second issuer | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` | (Aya only) |

These keys come from Hardhat's public test set. Never send real money to them or use them on any other network.

## Step 4: start your module as usual (terminal 2)

Make sure your `.env` does **not** set the service to `mock`.

| Who | Command (from the project root) | Open |
|---|---|---|
| Ines | `cd frontend && npm run dev` | http://localhost:5173/issuer |
| Kawther | `cd frontend-student && npm run dev` | http://localhost:5174 |
| Yasmine | `cd frontend && npm run dev` | http://localhost:5173/verify |

Connect MetaMask (network **Team Local**). The contract is at `0x5FbDB2315678afecb367f032d93F642f64180aa3`, which is already in the app config.

## Remix (for the "contract rejects unauthorised calls" steps)

1. Open https://remix.ethereum.org and load `contracts/CredentialRegistry.sol`.
2. Compile it with **0.8.24**.
3. Deploy & Run → Environment: **Injected Provider - MetaMask** (with MetaMask on Team Local).
4. **At Address**: `0x5FbDB2315678afecb367f032d93F642f64180aa3`.

## If something goes wrong

| Problem | Fix |
|---|---|
| Verification page says disconnected | The forwarder (step 2) is not running. |
| `nonce too high` / transaction stuck | Aya restarted the node: MetaMask → Settings → Advanced → **Clear activity tab data**, then reload. |
| MetaMask can't reach the network | Aya's IP changed: edit Team Local's RPC URL and restart the forwarder with the new IP. |
| A genuine PDF shows "does not match" | Use the original file from this package; never re-save it. |
