
import { useEffect, useRef, useState } from "react";
import { BrowserProvider, getAddress } from "ethers";
import { getStudentCredentials, STUDENT_MODE } from "./services";
import { VERIFICATION_BASE_URL } from "./config/contract";
import CredentialVerifier from "./components/CredentialVerifier";
import { describeError } from "./utils/errors";
import "./index.css";
import { QRCodeSVG } from "qrcode.react";

function App() {
  const [account, setAccount] = useState("");
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qrCredential, setQrCredential] = useState(null);

  // Only the newest request may update the list, so a slow answer for a
  // previous wallet can never replace the current wallet's credentials.
  const requestRef = useRef(0);
  const accountRef = useRef("");

  function getVerificationUrl(credentialId) {
    return `${VERIFICATION_BASE_URL}/verify/${credentialId}`;
  }

  // Shows a wallet, clearing everything that belonged to the previous one.
  function showAccount(address) {
    requestRef.current += 1;
    accountRef.current = address;
    setAccount(address);
    setCredentials([]);
    setQrCredential(null);
    setError("");
  }

  async function loadCredentials(address) {
    const request = ++requestRef.current;
    try {
      setLoading(true);
      setError("");

      const records = await getStudentCredentials(address);
      if (request === requestRef.current) setCredentials(records);
    } catch (err) {
      console.error(err);
      if (request === requestRef.current) {
        setError(describeError(err));
        setCredentials([]);
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }

  async function connectWallet() {
    setError("");

    if (!window.ethereum) {
      setError("MetaMask is not installed. Please install it first.");
      return;
    }

    try {
      const provider = new BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);

      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      showAccount(address);
      await loadCredentials(address);
    } catch (err) {
      console.error(err);
      setError(
        err.code === 4001 || err.code === "ACTION_REJECTED"
          ? "You rejected the wallet connection request."
          : describeError(err)
      );
    }
  }

  function disconnectWallet() {
    showAccount("");
    setLoading(false);
  }

  useEffect(() => {
    if (!window.ethereum) return;

    // A different MetaMask account: clear the old wallet's data at once.
    async function handleAccountsChanged(accounts) {
      if (accounts.length === 0) {
        disconnectWallet();
        return;
      }

      const newAddress = getAddress(accounts[0]);
      showAccount(newAddress);
      await loadCredentials(newAddress);
    }

    // Another network: reload, which re-checks the chain and the contract.
    async function handleChainChanged() {
      const current = accountRef.current;
      if (!current) return;
      showAccount(current);
      await loadCredentials(current);
    }

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    // Reconnect silently if this site is already connected in MetaMask.
    if (STUDENT_MODE === "real") {
      window.ethereum
        .request({ method: "eth_accounts" })
        .then((accounts) => {
          if (accounts.length > 0 && !accountRef.current) {
            handleAccountsChanged(accounts);
          }
        })
        .catch(() => {});
    }

    return () => {
      window.ethereum.removeListener(
        "accountsChanged",
        handleAccountsChanged
      );
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function formatDate(timestamp) {
    return new Date(Number(timestamp) * 1000).toLocaleDateString(
      undefined,
      {
        day: "numeric",
        month: "short",
        year: "numeric",
      }
    );
  }

  function shortenAddress(address) {
    if (!address) return "";
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  const activeCount = credentials.filter(
    (credential) => !credential.revoked
  ).length;

  const revokedCount = credentials.filter(
    (credential) => credential.revoked
  ).length;

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">C</div>
          <span>CredVerify</span>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-label">MENU</p>

          <div className="nav-item active">
            <span className="nav-icon">▦</span>
            My Credentials
          </div>

          
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <div className="help-icon">?</div>
            <div>
              <strong>Need help?</strong>
              <p>Contact your institution</p>
            </div>
          </div>
          <p className="sidebar-version">Academic Credential System</p>
        </div>
      </aside>

      <main className="main-content">
        {STUDENT_MODE === "mock" && (
          <div className="mock-banner" role="status">
            <strong>MOCK MODE</strong> Sample credentials only. No blockchain is
            read. Remove VITE_STUDENT_SERVICE=mock to use the real registry.
          </div>
        )}

        <header className="topbar">
          <div>
            <p className="breadcrumb">Student Portal / Dashboard</p>
            <h1>My Dashboard</h1>
          </div>

          <div className="wallet-area">
            {account ? (
              <>
                <div className="wallet-connected">
                  <span className="connection-dot"></span>
                  <span>{shortenAddress(account)}</span>
                </div>
                <button
                  className="disconnect-button"
                  onClick={disconnectWallet}
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button className="connect-button" onClick={connectWallet}>
                Connect Wallet
              </button>
            )}
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <p className="eyebrow">STUDENT OVERVIEW</p>
            <h2>Welcome to your credential dashboard</h2>
            <p className="welcome-description">
              View and manage your academic credentials securely.
            </p>
          </div>
          <div className="welcome-decoration">✓</div>
        </section>

        {!account && (
          <section className="connect-notice">
            <div className="notice-icon">⌁</div>
            <div>
              <h3>Connect your wallet to get started</h3>
              <p>
                Connect the MetaMask wallet associated with your student
                credentials to view your records.
              </p>
            </div>
            <button className="connect-button" onClick={connectWallet}>
              Connect Wallet
            </button>
          </section>
        )}

        {/* Connection errors (rejected request, no MetaMask) before any wallet is shown. */}
        {!account && error && (
          <div className="error-message connect-error" role="alert">
            {error}
          </div>
        )}

        {account && (
          <>
            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-top">
                  <span>Total Credentials</span>
                  <span className="stat-icon purple">▤</span>
                </div>
                <strong>{credentials.length}</strong>
                <p>All your issued records</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Active Credentials</span>
                  <span className="stat-icon green">✓</span>
                </div>
                <strong>{activeCount}</strong>
                <p>Currently valid records</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Revoked Credentials</span>
                  <span className="stat-icon red">!</span>
                </div>
                <strong>{revokedCount}</strong>
                <p>Records no longer valid</p>
              </div>
            </section>

            <section className="credentials-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">YOUR RECORDS</p>
                  <h2>My Credentials</h2>
                  <p className="section-description">
                    Academic certificates associated with your wallet.
                  </p>
                </div>

                <div className="section-actions">
                  <span className="record-count">
                    {credentials.length} records
                  </span>
                  <button
                    type="button"
                    className="qr-button"
                    onClick={() => loadCredentials(account)}
                    disabled={loading}
                  >
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </div>

              {loading && (
                <div className="message-card">
                  <div className="loader"></div>
                  <p>Loading your credentials...</p>
                </div>
              )}

              {error && (
                <div className="error-message">
                  {error}
                </div>
              )}

              {!loading && !error && credentials.length === 0 && (
                <div className="empty-state">
                  <div className="empty-icon">▤</div>
                  <h3>No credentials found</h3>
                  <p>
                    There are no academic credentials associated with this
                    wallet yet.
                  </p>
                </div>
              )}

              {!loading && credentials.length > 0 && (
                <div className="credentials-grid">
                  {credentials.map((credential) => (
                    <article
                      className="credential-card"
                      key={credential.credentialId}
                    >
                      <div className="credential-card-top">
                        <div className="certificate-icon">▤</div>

                        <span
                          className={
                            credential.revoked
                              ? "status-badge revoked"
                              : "status-badge active-status"
                          }
                        >
                          <span className="status-dot"></span>
                          {credential.revoked ? "Revoked" : "Active"}
                        </span>
                      </div>

                      <h3>{credential.title}</h3>

                      <div className="credential-details">
                        <div className="detail-row">
                          <span>Issuer address</span>
                          <strong title={credential.issuerAddress}>
                            {shortenAddress(credential.issuerAddress)}
                          </strong>
                        </div>

                        <div className="detail-row">
                          <span>Issue date</span>
                          <strong>{formatDate(credential.issuedAt)}</strong>
                        </div>
                      </div>

                      <div className="credential-id">
                        <span>Credential ID</span>
                        <p title={credential.credentialId}>
                          {shortenAddress(credential.credentialId)}
                        </p>
                      </div>
                      <div className="qr-section">
                        <button
                          className="qr-button"
                          onClick={() =>
                            setQrCredential(
                              qrCredential === credential.credentialId
                                ? null
                                : credential.credentialId
                            )
                          }
                        >
                          {qrCredential === credential.credentialId
                            ? "Hide QR Code"
                            : "Show QR Code"}
                        </button>

                        {qrCredential === credential.credentialId && (
                          <div className="qr-display">
                            <QRCodeSVG
                              value={getVerificationUrl(credential.credentialId)}
                              size={160}
                              level="H"
                              includeMargin
                            />
                            <p>Scan to verify this credential</p>
                          </div>
                        )}

                        <a
                          className="verify-link"
                          href={getVerificationUrl(credential.credentialId)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open public verification page
                        </a>
                      </div>

                      <CredentialVerifier
                        credentialId={credential.credentialId}
                        account={account}
                      />

                      <div className="card-footer">
                        <span>Blockchain record</span>
                        <span className="verified-label">
                          <span>✓</span> Recorded
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <footer className="page-footer">
          Blockchain-Based Academic Credential Verification
        </footer>
      </main>
    </div>
  );
}

export default App;
