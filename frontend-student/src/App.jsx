
import { useEffect, useState } from "react";
import { BrowserProvider } from "ethers";
import { getStudentCredentials } from "./services/credentialService";
import "./index.css";
import { QRCodeSVG } from "qrcode.react";

function App() {
  const [account, setAccount] = useState("");
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qrCredential, setQrCredential] = useState(null);

  function getVerificationUrl(credentialId) {
    const baseUrl =
      import.meta.env.VITE_VERIFICATION_BASE_URL ||
      window.location.origin;

    return `${baseUrl}/verify/${credentialId}`;
  }

  async function loadCredentials(address) {
    try {
      setLoading(true);
      setError("");

      const records = await getStudentCredentials(address);
      setCredentials(records);
    } catch (err) {
      console.error(err);
      setError("Could not retrieve credentials. Please try again.");
      setCredentials([]);
    } finally {
      setLoading(false);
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

      setAccount(address);
      await loadCredentials(address);
    } catch (err) {
      console.error(err);
      setError(
        err.code === 4001
          ? "You rejected the wallet connection request."
          : "Wallet connection failed."
      );
    }
  }

  function disconnectWallet() {
    setAccount("");
    setCredentials([]);
    setError("");
  }

  useEffect(() => {
    if (!window.ethereum) return;

    async function handleAccountsChanged(accounts) {
      if (accounts.length === 0) {
        disconnectWallet();
        return;
      }

      const newAddress = accounts[0];
      setAccount(newAddress);
      await loadCredentials(newAddress);
    }

    window.ethereum.on("accountsChanged", handleAccountsChanged);

    return () => {
      window.ethereum.removeListener(
        "accountsChanged",
        handleAccountsChanged
      );
    };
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
            Dashboard
          </div>

          <div className="nav-item">
            <span className="nav-icon">▤</span>
            My Credentials
          </div>

          <div className="nav-item">
            <span className="nav-icon">⌕</span>
            Verification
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

                <span className="record-count">
                  {credentials.length} records
                </span>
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
                      </div>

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
