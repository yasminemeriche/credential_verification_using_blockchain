import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

import { useIssuer } from "../../context/IssuerContext.jsx";
import { CHAIN_ID } from "../../config/chain.js";
import { MockBanner, MockWalletPrompt } from "../../components/issuer/MockControls.jsx";
import { ErrorNotice, Loading, Notice, Panel } from "../../components/issuer/ui.jsx";
import { shortAddress } from "../../utils/format.js";
import {
  canIssue,
  canListCredentials,
  canManageIssuers,
  describeRole
} from "../../utils/issuer_permissions.js";

function Navigation({ roles, connected }) {
  const items = [
    { to: "/issuer", label: "Overview", end: true, show: true },
    { to: "/issuer/issue", label: "Issue credential", show: canIssue(roles) },
    { to: "/issuer/credentials", label: "Issued credentials", show: canListCredentials(roles) },
    { to: "/issuer/admin/issuers", label: "Issuer management", show: canManageIssuers(roles), admin: true },
    { to: "/issuer/settings", label: "Network and wallet", show: true }
  ].filter((item) => item.show && (connected || item.to === "/issuer/settings" || item.end));

  return (
    <nav className="ia-nav" aria-label="Issuer dashboard">
      <p className="ia-nav-label" aria-hidden="true">MENU</p>
      <ul>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={({ isActive }) => `ia-nav-link${isActive ? " is-active" : ""}`}>
              {item.label}
              {item.admin && <span className="ia-nav-tag">Admin</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ConnectPanel() {
  const { mode, service, connect, connecting, connectError } = useIssuer();
  const controls = service?.mockControls;

  return (
    <Panel className="ia-connect">
      <p className="ia-eyebrow">Issuer dashboard</p>
      <h1>Connect a wallet</h1>
      <p className="ia-lede">
        Issuing and revoking credentials requires a wallet. Your role is read
        from the CredentialRegistry contract.
      </p>

      {controls ? (
        <ul className="ia-identity-list">
          {controls.identities.map((identity) => (
            <li key={identity.key}>
              <button type="button" className="ia-identity" onClick={() => controls.selectIdentity(identity.key)}>
                <span className="ia-identity-name">{identity.label}</span>
                <span className="ia-identity-hint">{identity.hint}</span>
                <code className="ia-mono">{shortAddress(identity.address)}</code>
              </button>
            </li>
          ))}
        </ul>
      ) : service && !service.hasWallet ? (
        <Notice tone="warning" title="MetaMask is not installed">
          <p>
            Install the MetaMask browser extension, add the project network
            (chain {CHAIN_ID}) and reload this page.
          </p>
        </Notice>
      ) : (
        <>
          <button
            type="button"
            className="ia-button"
            onClick={connect}
            disabled={!service || connecting}
          >
            {connecting ? "Waiting for MetaMask…" : mode === "real" ? "Connect MetaMask" : "Connect"}
          </button>
          {connectError && <ErrorNotice title="Could not connect" error={connectError} />}
        </>
      )}
    </Panel>
  );
}

function SessionGate({ children }) {
  const { status, error, chainId, contractInfo, refresh } = useIssuer();
  const { pathname } = useLocation();
  const onSettings = pathname.startsWith("/issuer/settings");

  if (status === "loading") return <Loading label="Reading wallet and contract…" />;

  if (status === "unavailable") {
    return <ErrorNotice title="The issuer service is not available" error={error} />;
  }

  if (onSettings) return children;

  if (status === "disconnected") return <ConnectPanel />;

  if (status === "wrong-network") {
    return (
      <Notice tone="warning" title="Wrong network">
        <p>
          Your wallet is on chain {String(chainId)}. Switch it to chain {CHAIN_ID}
          , the network where the registry is deployed.
        </p>
      </Notice>
    );
  }

  if (status === "no-contract") {
    return (
      <Notice tone="warning" title="No contract at the configured address">
        <p>
          Nothing is deployed at {contractInfo?.address}. The contract may not be
          deployed yet, or the local blockchain was restarted.
        </p>
      </Notice>
    );
  }

  if (status === "error") {
    return <ErrorNotice title="Could not read the registry" error={error} onRetry={refresh} />;
  }

  return children;
}

export default function IssuerLayout() {
  const { status, account, roles, mode, disconnect, busy } = useIssuer();
  const connected = status === "ready";

  useEffect(() => {
    const previous = document.title;
    document.title = "Issuer Dashboard · Credential Registry";
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="issuer-app">
      {mode === "mock" && <MockBanner />}

      <div className="ia-shell">
        <aside className="ia-sidebar">
          <Link to="/issuer" className="ia-brand">
            <span className="ia-brand-icon" aria-hidden="true">C</span>
            <span>
              <span className="ia-brand-name">CredVerify</span>
              <span className="ia-brand-sub">Issuer portal</span>
            </span>
          </Link>

          <Navigation roles={roles} connected={connected} />

          <div className="ia-sidebar-foot">
            {account ? (
              <>
                <p className="ia-sidebar-label">Connected wallet</p>
                <p className="ia-sidebar-account">
                  <span className="ia-dot" aria-hidden="true" />
                  <code>{shortAddress(account)}</code>
                </p>
                <p className="ia-sidebar-role">{roles ? describeRole(roles) : "Role unknown"}</p>
                <button type="button" className="ia-link-button" onClick={disconnect} disabled={busy}>
                  Disconnect
                </button>
              </>
            ) : (
              <p className="ia-sidebar-label">No wallet connected</p>
            )}
            <Link to="/verify" className="ia-link-button">
              Public verification page
            </Link>
          </div>
        </aside>

        <main className="ia-main">
          <SessionGate>
            {/* A new wallet remounts the page, so no form keeps another wallet's data. */}
            <div key={account ?? "none"}>
              <Outlet />
            </div>
          </SessionGate>
        </main>
      </div>

      <MockWalletPrompt />
    </div>
  );
}
