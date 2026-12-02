# Local network test: setup, connection, scenario and video

Author: Aya (smart contract and blockchain core)

This guide runs the whole DApp on a **private Ethereum network** hosted on Aya's laptop. Ines, Kawther and Yasmine join it over the same Wi-Fi. There is no Sepolia, no mainnet and no real money. Every account is a Hardhat test account holding 10,000 test ETH, which has no value.

The setup changes no front-end code: each member runs their own module exactly as during development.

```
                 phone hotspot (same network for everyone)

   Aya's laptop (host)                     Each teammate's laptop
   ┌───────────────────────────┐          ┌────────────────────────────────────┐
   │ npm run node   0.0.0.0:8545│◄────────│ npm run forward -- HOST_IP          │
   │ (the blockchain)          │  JSON-RPC│   127.0.0.1:8545 → HOST_IP:8545     │
   │                           │◄────────│ MetaMask "Team Local" → HOST_IP:8545│
   │ frontend/ :5173 (admin)   │          │ own app on localhost (5173 / 5174)  │
   └───────────────────────────┘          └────────────────────────────────────┘
```

Why the forwarder: `frontend/src/config/chain.js` reads the chain from `http://127.0.0.1:8545`. On a teammate's laptop that address is the teammate's own machine. `npm run forward -- HOST_IP` listens on that address and passes everything to Aya's node, so the apps reach the shared chain unchanged.

| Setting | Value |
|---|---|
| Chain ID | `31337` (`0x7a69`) |
| RPC URL in MetaMask | `http://HOST_IP:8545` (`HOST_IP` = Aya's IP on the hotspot) |
| Contract address | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| Currency | `ETH` (test only) |

---

## 1. Files added for the local network

| File | Purpose |
|---|---|
| `hardhat.config.js` | Adds chain ID 31337, the test accounts, and the `lan` network (the running node). No private key, no public network. |
| `package.json` | Adds the scripts `test`, `node`, `deploy`, `info`, `smoke`, `rehearsal`, `forward`. |
| `scripts/deploy.js` | Deploys, authorises issuers #1 and #2, writes `deployment/deployment.json`, checks the address the front-ends expect. |
| `scripts/roles.js` | Which account each member plays. |
| `scripts/lan.js` | Finds the host's IP on the hotspot. |
| `scripts/network-info.js` | Prints the host IP, the MetaMask settings and each member's test key; checks that the node answers. |
| `scripts/smoke-test.js` | Read-only health check of the live deployment. |
| `scripts/rehearsal.js` | Runs the whole scenario automatically on a throwaway chain (30 checks). |
| `scripts/forward-rpc.js` | Teammates' forwarder: `127.0.0.1:8545` → host node. |
| `sample-pdfs/` | `certificate_original.pdf`, `certificate_modified.pdf` (the forgery), `award_original.pdf`. |
| `documentation/LOCAL_NETWORK.md` | This guide. |

Optional: add `deployment/` to `.gitignore`, since the deployment file is regenerated every session.

## 2. Before the meeting (Aya)

```bash
npm install
npm test              # expect: 37 passing
npm run rehearsal     # expect: Result: 30 passed, 0 failed  (save this output for the report)
```

**Open port 8545 on the firewall.**

* **Windows** (PowerShell as Administrator):

  ```powershell
  netsh advfirewall firewall add rule name="Hardhat 8545" dir=in action=allow protocol=TCP localport=8545
  ```

  Then set the hotspot connection to **Private** (Settings → Network → Wi-Fi → network profile type). Allow Node.js on private networks if Windows asks.
* **macOS:** System Settings → Network → Firewall. Allow incoming connections for `node`.

**Send the team:**

* the three files in `sample-pdfs/`;
* `scripts/forward-rpc.js`, if they don't pull your branch (it needs no install, only Node.js);
* this guide.

Use a **phone hotspot**, not the university Wi-Fi. Campus networks usually block laptop-to-laptop traffic.

## 3. Start the network (Aya, on the day)

Everyone joins the hotspot first. Then use two terminals in the repository root.

**Terminal 1: the node (keep it open the whole session)**

```bash
npm run node
```

This listens on `0.0.0.0:8545` with chain ID 31337. Each transaction appears here (function, tx hash, block), so this terminal is the explorer.

**Terminal 2: deploy once, then check**

```bash
npm run deploy     # deploys from #0, authorises #1 and #2
npm run info       # your HOST_IP + the key for each teammate
npm run smoke      # every line PASS
```

Write `HOST_IP` in the group chat. Run `deploy` **only once** per node start. A second deployment gets a different address, and the script will warn you.

If `info` shows several IP addresses, use the hotspot one (often `192.168.x.x` or `172.20.10.x` on an iPhone hotspot). To force it: `HOST_IP=192.168.x.x npm run deploy`. In PowerShell: `$env:HOST_IP="192.168.x.x"`.

For your admin actions, run your own copy of the issuer app (`cd frontend && npm run dev`) and open `http://localhost:5173/issuer`. Your laptop needs no forwarder.

## 4. How teammates connect

Each teammate does this once, in about 5 minutes.

1. **Join Aya's hotspot.**
2. **Start the forwarder** in the repository root (or wherever `forward-rpc.js` is), and keep it open:

   ```bash
   node scripts/forward-rpc.js HOST_IP
   ```

   It must print `Shared node reached (chain ID 31337)`. If it says it cannot reach the node, check `HOST_IP`, the hotspot and Aya's firewall. If port 8545 is busy, stop any local Hardhat node on your laptop first.
3. **Add the network in MetaMask.** Network menu → Add a custom network:
   * Name: `Team Local`
   * RPC URL: `http://HOST_IP:8545`
   * Chain ID: `31337`
   * Symbol: `ETH`

   Ignore the chain-ID warning.
4. **Import your test account.** MetaMask → Add account → **Import private key**, using your key from Aya's `npm run info`. Rename the account after its role. You should see 10,000 ETH.

   > Use a separate browser profile with only these test accounts, so no real wallet appears on screen or in the video.
5. **Start your own module** as you did during development, and check that it doesn't use mock mode:

| Member | Account(s) | Start | Open |
|---|---|---|---|
| Ines | #1 issuer | `cd frontend && npm run dev` | `http://localhost:5173/issuer` |
| Kawther | #3 student, #4 empty student | `cd frontend-student && npm run dev` | `http://localhost:5174` |
| Yasmine | #5 verifier / unauthorised | `cd frontend && npm run dev` | `http://localhost:5173/verify` |
| Aya | #0 admin, #2 second issuer | `cd frontend && npm run dev` | `http://localhost:5173/issuer` |

**Remix (for the access-control proofs).** The interface hides buttons from wallets that have no role. To show that the **contract itself** rejects them:

1. Open remix.ethereum.org and load `contracts/CredentialRegistry.sol`.
2. Compile it with 0.8.24.
3. In Deploy & Run, choose **Injected Provider – MetaMask** (MetaMask on Team Local).
4. Use **At Address** with `0x5FbDB2315678afecb367f032d93F642f64180aa3`.

**About QR links.** The student app builds links as `http://localhost:5173/verify/<id>`. Opened on Yasmine's laptop, that link reaches *her own* verification page, which works because she runs it with the forwarder. A phone cannot open it. In the test, the phone only shows that the QR decodes to the right link, and the link is then opened on Yasmine's laptop. Making QR links work on any device is a front-end change for the module owner.

## 5. If the node restarts

Restarting erases every credential.

1. Aya runs `npm run node`, then `npm run deploy` once. The contract gets the same address.
2. Everyone runs MetaMask → Settings → Advanced → **Clear activity tab data**, then reloads their page.
3. Restart the scenario from Act 2.

| Symptom | Fix |
|---|---|
| Forwarder: "Could not reach the shared node" | Wrong IP, Aya's firewall, or Wi-Fi isolation. Use the phone hotspot. |
| Verification page shows the network as disconnected | The forwarder is not running on that laptop. |
| MetaMask "Could not fetch chain ID" | Wrong RPC URL, or the hotspot changed IP. Edit Team Local in MetaMask and restart the forwarder with the new IP. |
| `nonce too high` / transaction stuck | The node was restarted: clear MetaMask activity tab data. |
| "No registry at the configured address" | The node restarted without a deploy, or it was deployed twice. Restart the node and deploy once. |
| A genuine PDF shows "does not match" | The file was re-saved. Use the original from `sample-pdfs/`. |

## 6. The test scenario

The scenario has 30 steps in 6 acts and takes about 45 minutes. Run it in order and write PASS/FAIL (and the tx hash where there is one) in the last column. The "Remix" steps call the contract directly with the MetaMask account named.

### Act 1: Setup and access control

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 1.1 | Aya | `npm run smoke` | Every line PASS | |
| 1.2 | Everyone | Open your module and connect the wallet | Each page shows the connected address and network 31337 | |
| 1.3 | Yasmine (#5) | Remix: `issueCredential` with any ID, her address, any hash, "Fake diploma" | **Reverts:** "Caller is not an authorized issuer" | |
| 1.4 | Kawther (#3) | Remix: `addIssuer(her own address)` | **Reverts:** "Only the contract admin can do this" | |
| 1.5 | Yasmine (#5) | Open `localhost:5173/issuer` with #5 | Shown as an unauthorised wallet; cannot issue | |

### Act 2: Issuance

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 2.1 | Ines (#1) | Submit the form with an empty title, then an invalid wallet address | Validation error; no MetaMask popup | |
| 2.2 | Ines (#1) | Issue to #3: title "Blockchain Module - Course Completion", file `certificate_original.pdf` | Confirmed; tx hash in the UI; `issueCredential` in Aya's terminal 1 | |
| 2.3 | Ines (#1) | Remix: `issueCredential` again with the **same ID** (copied from her dashboard) | **Reverts:** "Credential ID has already been used" | |
| 2.4 | Ines (#1) | Start another issuance, then click **Reject** in MetaMask | UI reports the rejection; nothing recorded | |
| 2.5 | Aya (#2) | Issue to #3: "Hackathon 2026 - 1st Place", file `award_original.pdf` | Confirmed (a second issuer works) | |

### Act 3: Student dashboard and QR

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 3.1 | Kawther (#3) | Open the student dashboard | 2 credentials with title, issuer, date, Valid | |
| 3.2 | Kawther (#4) | Switch MetaMask to #4 and reload | Empty list | |
| 3.3 | Kawther (#3) | Open the certificate and generate its QR | QR shown; link ends with `/verify/<the credential ID>` | |

### Act 4: Public verification

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 4.1 | Yasmine | Scan Kawther's QR with a phone to read the link, then open that link on her laptop (or paste the ID) | Verification page loads the certificate | |
| 4.2 | Yasmine | Upload `certificate_original.pdf` | **Valid**, with Ines's address and the date | |
| 4.3 | Yasmine | Upload `certificate_modified.pdf` | **Document does not match** | |
| 4.4 | Yasmine | Upload `award_original.pdf` for the certificate ID | **Does not match** (wrong document) | |
| 4.5 | Yasmine | Enter a random 32-byte ID (change one character of a real one) | **Not found** | |

### Act 5: Revocation

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 5.1 | Kawther (#3) | Remix: `revokeCredential(certificate ID)` | **Reverts:** "Only the original issuer or admin can revoke" | |
| 5.2 | Yasmine (#5) | Same call | Same revert | |
| 5.3 | Ines (#1) | Revoke the certificate from the issuer dashboard | Confirmed; `revokeCredential` in terminal 1 | |
| 5.4 | Yasmine | Verify again with `certificate_original.pdf` | **Revoked** (not valid, even though the hash matches) | |
| 5.5 | Kawther (#3) | Reload the dashboard | Certificate Revoked; award still Valid | |
| 5.6 | Ines (#1) | Remix: revoke the same ID again | **Reverts:** "Credential is already revoked" | |

### Act 6: Issuer management and immutability

| Step | Who (account) | Action | Expected result | Result |
|---|---|---|---|---|
| 6.1 | Ines (#1) | Remix: `removeIssuer(#2 address)` | **Reverts:** "Only the contract admin can do this" | |
| 6.2 | Aya (#0) | Remove #2 on the issuer dashboard's issuer-management page | Confirmed | |
| 6.3 | Aya (#2) | Try to issue a new credential (dashboard or Remix) | Blocked / **reverts:** "Caller is not an authorized issuer" | |
| 6.4 | Aya (#2) | Remix: `revokeCredential(award ID)` | **Reverts**: a removed issuer cannot revoke | |
| 6.5 | Yasmine | Verify the award with `award_original.pdf` | Still **Valid**: past credentials are kept | |
| 6.6 | Aya (#0) | Revoke the award as admin; then Remix `getCredential(certificate ID)` | Admin revocation confirmed; the revoked record still holds its original hash and issuer | |

The same steps run automatically with `npm run rehearsal` (30 checks), which is useful as a dry run and as evidence for the report.

## 7. What to record for the video

**Recording setup**

* Each member records **their own laptop's screen**. Use Windows Game Bar (Win + Alt + R) or OBS on Windows, Cmd + Shift + 5 on macOS. Aya also keeps **terminal 1 visible**, because it proves every action happened on the local chain.
* Use the browser profile that holds only the test accounts. Never show a real wallet, a seed phrase or a private key other than the public test keys.
* Zoom the browser to about 125% so addresses and results are readable. Say each step's number aloud, so the clips are easy to cut together.

**Shot list (about 8–10 minutes after editing)**

| # | Who records | Shows | Steps | ≈ time |
|---|---|---|---|---|
| 1 | Aya | Title, team, the problem; why a private network instead of Sepolia (the topology diagram) | none | 0:45 |
| 2 | Aya | `npm test` → 37 passing; `npm run node` banner (0.0.0.0:8545, accounts); `npm run deploy` summary (address, issuers authorised); `npm run smoke` PASS | 1.1 | 1:00 |
| 3 | Any teammate | Forwarder "Shared node reached (chain ID 31337)"; MetaMask Team Local network and the 10,000 ETH test account | 1.2 | 0:30 |
| 4 | Yasmine, Kawther | Remix calls rejected with the revert messages: issue by #5, `addIssuer` by #3 | 1.3–1.4 | 0:40 |
| 5 | Ines (+ Aya's terminal) | Issue the certificate: form, PDF hash, MetaMask confirmation, tx hash; cut to terminal 1 showing `issueCredential` | 2.2 | 1:00 |
| 6 | Ines | Duplicate ID rejected; MetaMask Reject handled | 2.3–2.4 | 0:30 |
| 7 | Kawther | Dashboard with 2 credentials; empty list for #4; QR generated | 3.1–3.3 | 0:50 |
| 8 | Yasmine | Phone reads the QR → link opened → **Valid**; modified PDF → **does not match**; unknown ID → **not found** | 4.1–4.5 | 1:15 |
| 9 | Kawther, Ines, Yasmine | Holder's revoke rejected; Ines revokes; verifier shows **Revoked**; student dashboard shows Revoked | 5.1–5.5 | 1:00 |
| 10 | Aya | Admin removes #2; #2 cannot issue or revoke; the award stays Valid; admin override | 6.2–6.6 | 1:00 |
| 11 | Aya | `npm run rehearsal` → 30 passed; closing summary and limitations | none | 0:30 |

**Also capture as screenshots for the report:**

* the node banner, the deploy summary and the smoke-test output;
* Valid (4.2), Does not match (4.3), Not found (4.5) and Revoked (5.4);
* each Remix revert (1.3, 5.1, 6.3);
* the phone reading the QR (4.1);
* the filled-in result table.

## Security note

The keys come from Hardhat's **public** test mnemonic. Anyone who can reach port 8545 can use them and the node's developer commands. Run the node only on the team's password-protected hotspot, stop it after the session, and never use these keys anywhere else.
