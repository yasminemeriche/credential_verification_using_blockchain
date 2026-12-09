# Blockchain-Based Academic Credential Verification

A decentralized application (DApp) for issuing, managing, and verifying academic credentials using Ethereum smart contracts.

The platform allows authorized institutions to register academic certificates on a blockchain, students to access their credentials, and third parties to verify document authenticity without contacting the issuing institution.

## Project Overview

Traditional academic certificate verification often requires contacting the issuing institution. This process can be slow and does not always provide an easy way to detect modified or forged documents.

This project proposes a blockchain-based solution using a smart contract registry and cryptographic document hashing.

Instead of storing complete PDF certificates on the blockchain, the application calculates a **Keccak-256 fingerprint** of each document. During verification, the uploaded PDF is hashed again and compared with the registered fingerprint.

The system also checks the credential's revocation status.

## Main Features

### 1. Issuer Dashboard
- Connect institutional wallets through MetaMask.
- Issue academic credentials.
- Register and remove authorized issuer wallets.
- Revoke previously issued credentials.
- View credential details and transaction information.

### 2. Student Dashboard
- Connect student wallets through MetaMask.
- Retrieve credentials associated with the connected wallet.
- View credential information and status.
- Generate QR codes and public verification links.
- Check a PDF against an existing credential.

### 3. Public Credential Verification
- Verify credentials using a unique Credential ID.
- Open verification pages directly through QR codes and shared links.
- Upload PDF certificates for verification.
- Calculate and compare document fingerprints locally in the browser.
- Check the current blockchain revocation status.

The public verifier does not require a MetaMask connection.

### Verification Results

The application supports four possible verification outcomes:

| Result | Meaning |
|---|---|
| Valid | The document matches the registered hash and the credential is not revoked. |
| Document does not match | The uploaded PDF has a different hash. |
| Revoked | The document matches, but the credential has been revoked. |
| Not found | The supplied Credential ID does not exist. |

## System Architecture

The application is built around the `CredentialRegistry` smart contract, which manages credential issuance, authorization, and revocation.

The three frontend modules interact with the same smart contract through Ethers.js.

- **On-chain:** Credential IDs, wallet addresses, document hashes, titles, timestamps, and revocation status.
- **Off-chain:** Original PDF files and personal information.

The PDF is never uploaded to the blockchain. Its fingerprint is calculated locally in the browser.

## Technologies Used

- **Solidity** – Smart contract development.
- **Ethereum** – Blockchain infrastructure.
- **Hardhat** – Smart contract development, testing, and deployment.
- **React.js** – Frontend development.
- **Vite** – Frontend development environment.
- **Ethers.js v6** – Smart contract interaction.
- **MetaMask** – Wallet connection and transaction signing.
- **Keccak-256** – Document fingerprinting.
- **Vitest** – Frontend testing.

## Project Structure

```text
credential_verification_using_blockchain/
│
├── contracts/             # CredentialRegistry smart contract
├── scripts/               # Deployment and network scripts
├── tests/                 # Smart contract tests
│
├── frontend/              # Issuer dashboard and public verifier
│   └── src/
│       ├── pages/
│       ├── services/
│       ├── components/
│       └── utils/
│
├── frontend-student/      # Student dashboard and QR generation
│   └── src/
│
├── docs/                  # Project documentation
│   └── Report_blockchain.pdf
│
└── README.md
```

## Testing

The project was tested through smart contract tests, frontend tests, integration tests, and manual end-to-end scenarios.

Document verification was tested using four main cases:

1. Original certificate: successful verification.
2. Modified certificate: hash mismatch.
3. Unknown credential ID: credential not found.
4. Revoked certificate: revoked status displayed.

The project report documents the following results:

- 37 smart contract tests passed.
- 213 frontend tests passed with zero failures.
- 22 out of 22 cross-application browser checks passed.
- Manual integration testing with MetaMask completed successfully.

## Documentation

The complete project report includes the system architecture, smart contract implementation, frontend modules, screenshots, security considerations, and testing results.

📄 **[Read the Full Project Report](Report_blockchain.pdf)**

## Demo

🎥 **[Watch the Project Demonstration]([ADD_GOOGLE_DRIVE_LINK_HERE](https://drive.google.com/drive/folders/1jtbjqOrjwyEl5p5lw4krA401CgdhGaPR?usp=sharing))**

## Project Contributors

| Team Member | Contribution |
|---|---|
| Aya Mouffok | Smart contract and blockchain core |
| Ines Sekfali | Issuer dashboard |
| Kawther Ikhlas Bouregaa | Student dashboard and QR code |
| Yasmine Meriche | Public verification system |

## Limitations and Future Improvements

The current demonstration uses a private local Hardhat blockchain.

Possible improvements include:

- Deploying a multi-node blockchain network shared by independent institutions.
- Using multi-signature administration.
- Deploying the application on a public test network.
- Adding a public verification URL accessible from any device.
- Integrating W3C Verifiable Credentials.

**Note:** Blockchain verification confirms that a document matches a record registered by an authorized issuer and that it has not been revoked. It does not independently prove the truth of the academic achievement.

