import { useEffect, useState, useSyncExternalStore } from "react";
import { useIssuer } from "../../context/IssuerContext.jsx";
import { shortAddress } from "../../utils/format.js";
import Dialog from "./Dialog.jsx";

function useMockState(controls) {
  return useSyncExternalStore(
    controls.subscribe,
    () => JSON.stringify(controls.getState())
  );
}

// Always visible in mock mode so simulated data is never mistaken for real data.
export function MockBanner() {
  const { service, busy } = useIssuer();
  const controls = service?.mockControls;
  if (!controls) return null;

  return <MockBannerInner controls={controls} busy={busy} />;
}

function MockBannerInner({ controls, busy }) {
  const state = JSON.parse(useMockState(controls));

  return (
    <div className="ia-mockbar" role="region" aria-label="Mock mode">
      <p>
        <strong>MOCK MODE</strong>
        <span>
          Simulated data in this browser tab. No blockchain is contacted, and
          a refresh resets everything.
        </span>
      </p>

      <div className="ia-mockbar-controls">
        <label>
          <span>Wallet</span>
          <select
            value={state.identityKey}
            disabled={busy}
            onChange={(event) => controls.selectIdentity(event.target.value)}
          >
            {!state.identityKey && <option value="">Not connected</option>}
            {controls.identities.map((identity) => (
              <option key={identity.key} value={identity.key}>
                {identity.label} ({shortAddress(identity.address)})
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Scenario</span>
          <select
            value={state.scenario}
            disabled={busy}
            onChange={(event) => controls.setScenario(event.target.value)}
          >
            {controls.scenarios.map((scenario) => (
              <option key={scenario.key} value={scenario.key}>
                {scenario.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

const METHOD_LABELS = {
  issueCredential: "Issue credential",
  revokeCredential: "Revoke credential",
  addIssuer: "Authorize issuer",
  removeIssuer: "Remove issuer"
};

// Stands in for the MetaMask confirmation window in mock mode.
export function MockWalletPrompt() {
  const { service } = useIssuer();
  const controls = service?.mockControls;
  const [request, setRequest] = useState(null);

  useEffect(() => {
    if (!controls) return undefined;

    let pending = null;
    controls.setConfirmHandler(
      (details) =>
        new Promise((resolve) => {
          pending = resolve;
          setRequest({ ...details, resolve });
        })
    );

    return () => {
      controls.setConfirmHandler(null);
      pending?.(false);
    };
  }, [controls]);

  if (!request) return null;

  function answer(approved) {
    request.resolve(approved);
    setRequest(null);
  }

  return (
    <Dialog
      title="Simulated wallet confirmation"
      onClose={() => answer(false)}
      actions={
        <>
          <button type="button" className="ia-button ia-button--secondary" onClick={() => answer(false)}>
            Reject
          </button>
          <button type="button" className="ia-button" onClick={() => answer(true)}>
            Confirm
          </button>
        </>
      }
    >
      <p className="ia-mock-note">
        This is not MetaMask. In mock mode nothing is signed or sent.
      </p>
      <dl className="ia-dl ia-dl--compact">
        <div className="ia-dl-row">
          <dt>Action</dt>
          <dd>{METHOD_LABELS[request.method] ?? request.method}</dd>
        </div>
        <div className="ia-dl-row">
          <dt>From</dt>
          <dd>
            <code className="ia-mono">{request.from}</code>
          </dd>
        </div>
        {Object.entries(request.details).map(([key, value]) => (
          <div className="ia-dl-row" key={key}>
            <dt>{key}</dt>
            <dd>
              <code className="ia-mono">{value}</code>
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
