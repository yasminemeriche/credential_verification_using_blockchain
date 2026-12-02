import { useState } from "react";

import { useIssuer, useIssuerData, useTransaction } from "../../context/IssuerContext.jsx";
import Dialog from "../../components/issuer/Dialog.jsx";
import RequireRole from "../../components/issuer/RequireRole.jsx";
import TransactionStatus from "../../components/issuer/TransactionStatus.jsx";
import {
  EmptyState,
  ErrorNotice,
  Field,
  Loading,
  Mono,
  Notice,
  PageHeader,
  Panel,
  RoleBadge
} from "../../components/issuer/ui.jsx";
import { canManageIssuers, sameAddress } from "../../utils/issuer_permissions.js";
import { validateAddress } from "../../utils/validate_issue_form.js";

function Management() {
  const { account, busy } = useIssuer();
  const { loading, data, error, retry } = useIssuerData(async (service) => {
    const [issuers, credentials] = await Promise.all([
      service.listIssuers(),
      service.listCredentials()
    ]);
    return { issuers, credentials };
  });

  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState("");
  const [lastAction, setLastAction] = useState(null);
  const [removing, setRemoving] = useState(null);
  const { transaction, run, running } = useTransaction();

  const issuers = data?.issuers ?? [];
  const issuedBy = (address) =>
    (data?.credentials ?? []).filter((record) => sameAddress(record.issuerAddress, address));

  async function authorize(address) {
    setLastAction({ type: "add", address });
    const receipt = await run((service, onStatus) => service.addIssuer(address, onStatus));
    if (receipt) setInput("");
  }

  function submitAdd(event) {
    event.preventDefault();
    const { value, error: problem } = validateAddress(input, "Issuer wallet address");
    if (problem) {
      setInputError(problem);
      return;
    }

    // The contract would reject this too; checking first saves a failed transaction.
    if (issuers.some((issuer) => issuer.authorized && sameAddress(issuer.address, value))) {
      setInputError("This wallet is already an authorized issuer.");
      return;
    }

    setInputError("");
    authorize(value);
  }

  async function confirmRemove() {
    const address = removing.address;
    setRemoving(null);
    setLastAction({ type: "remove", address });
    await run((service, onStatus) => service.removeIssuer(address, onStatus));
  }

  const disabled = running || busy;

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Issuer management"
        description="Authorize the wallets that may issue credentials. This extends the project guide, which defines these contract functions but no administration page."
      />

      <Panel title="Authorize an issuer" description="Only the contract owner can do this. The wallet can issue credentials as soon as the transaction is confirmed.">
        <form className="ia-inline-form" onSubmit={submitAdd} noValidate>
          <Field label="Issuer wallet address" htmlFor="ia-issuer-address" error={inputError}>
            <input
              id="ia-issuer-address"
              className="ia-input ia-input--mono"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                setInputError("");
              }}
              placeholder="0x…"
              autoComplete="off"
              spellCheck="false"
              aria-invalid={Boolean(inputError)}
              aria-describedby={inputError ? "ia-issuer-address-error" : undefined}
              disabled={disabled}
            />
          </Field>
          <button type="submit" className="ia-button" disabled={disabled}>
            Authorize issuer
          </button>
        </form>

        {transaction.state !== "idle" && lastAction && (
          <>
            <TransactionStatus transaction={transaction} />
            {transaction.state === "confirmed" && (
              <Notice tone="success">
                <p>
                  {lastAction.type === "add" ? "Authorized" : "Removed"}{" "}
                  <code className="ia-mono">{lastAction.address}</code>.
                </p>
              </Notice>
            )}
          </>
        )}
      </Panel>

      <Panel
        title="Known issuer wallets"
        description="Wallets that have ever been authorized, with their current status read from the contract."
      >
        {error && <ErrorNotice title="Could not load issuers" error={error} onRetry={retry} />}
        {!error && loading && !data && <Loading label="Loading issuers…" />}
        {!error && data && issuers.length === 0 && (
          <EmptyState title="No issuers yet">Authorize a wallet above to let it issue credentials.</EmptyState>
        )}

        {!error && issuers.length > 0 && (
          <div className="ia-table-wrap">
            <table className="ia-table">
              <thead>
                <tr>
                  <th scope="col">Wallet</th>
                  <th scope="col">Status</th>
                  <th scope="col">Credentials issued</th>
                  <th scope="col">
                    <span className="ia-visually-hidden">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {issuers.map((issuer) => {
                  const records = issuedBy(issuer.address);
                  return (
                    <tr key={issuer.address}>
                      <td data-label="Wallet">
                        <Mono value={issuer.address} short />
                        {sameAddress(issuer.address, account) && <span className="ia-you">You</span>}
                      </td>
                      <td data-label="Status">
                        <RoleBadge tone={issuer.authorized ? "active" : "warning"}>
                          {issuer.authorized ? "Authorized" : "Removed"}
                        </RoleBadge>
                      </td>
                      <td data-label="Credentials">
                        {records.length} ({records.filter((record) => !record.revoked).length} active)
                      </td>
                      <td className="ia-cell-action">
                        {issuer.authorized ? (
                          <button
                            type="button"
                            className="ia-button ia-button--danger-outline"
                            disabled={disabled}
                            onClick={() => setRemoving({ ...issuer, records })}
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ia-button ia-button--secondary"
                            disabled={disabled}
                            onClick={() => authorize(issuer.address)}
                          >
                            Authorize again
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {removing && (
        <Dialog
          title="Remove this issuer?"
          tone="danger"
          onClose={() => setRemoving(null)}
          actions={
            <>
              <button type="button" className="ia-button ia-button--secondary" onClick={() => setRemoving(null)}>
                Cancel
              </button>
              <button type="button" className="ia-button ia-button--danger" onClick={confirmRemove}>
                Remove issuer
              </button>
            </>
          }
        >
          <p className="ia-mono-block">{removing.address}</p>
          <ul className="ia-consequences">
            <li>It can no longer issue credentials.</li>
            <li>It can no longer revoke the credentials it issued.</li>
            <li>
              Its {removing.records.filter((record) => !record.revoked).length} active
              credential(s) <strong>stay valid</strong>. Only you, as contract owner, can revoke them.
            </li>
            <li>If you authorize it again later, it regains both rights, including revoking its earlier credentials.</li>
          </ul>
          {sameAddress(removing.address, account) && (
            <p>
              <strong>This is your own wallet.</strong> You will stay contract owner but will no longer be able to issue.
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}

export default function IssuerManagementPage() {
  return (
    <RequireRole
      allow={canManageIssuers}
      title="Issuer management"
      explanation="Only the contract owner, the wallet that deployed the contract, can authorize or remove issuers."
    >
      <Management />
    </RequireRole>
  );
}
