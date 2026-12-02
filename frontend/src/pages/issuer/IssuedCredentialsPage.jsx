import { useState } from "react";
import { Link } from "react-router-dom";

import { useIssuer, useIssuerData } from "../../context/IssuerContext.jsx";
import RequireRole from "../../components/issuer/RequireRole.jsx";
import CredentialTable from "../../components/issuer/CredentialTable.jsx";
import {
  EmptyState,
  ErrorNotice,
  Loading,
  PageHeader,
  Panel
} from "../../components/issuer/ui.jsx";
import { canIssue, canListCredentials } from "../../utils/issuer_permissions.js";
import { countCredentials, filterCredentials } from "../../utils/filter_credentials.js";

const FILTERS = [
  ["all", "All"],
  ["active", "Active"],
  ["revoked", "Revoked"]
];

function CredentialList() {
  const { account, roles } = useIssuer();
  const bothRoles = roles.isOwner && roles.isAuthorizedIssuer;
  const [scope, setScope] = useState(roles.isOwner ? "all" : "own");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const { loading, data, error, retry } = useIssuerData(
    (service) => service.listCredentials(scope === "all" ? {} : { issuer: account }),
    [account, scope]
  );

  const records = data ?? [];
  const visible = filterCredentials(records, { query, status });
  const counts = countCredentials(records);

  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Issued credentials"
        description={
          scope === "all"
            ? "Every credential in the registry. As contract owner you can revoke any of them."
            : "Credentials issued by the connected wallet."
        }
        actions={
          canIssue(roles) && (
            <Link to="/issuer/issue" className="ia-button">
              Issue credential
            </Link>
          )
        }
      />

      <Panel>
        <div className="ia-toolbar">
          <div className="ia-search">
            <label htmlFor="ia-search">Search</label>
            <input
              id="ia-search"
              type="search"
              placeholder="Credential ID or title"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <div className="ia-segmented" role="group" aria-label="Status filter">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                className={status === key ? "is-active" : ""}
                onClick={() => setStatus(key)}
              >
                {label}
                <span className="ia-count">{key === "all" ? counts.total : counts[key]}</span>
              </button>
            ))}
          </div>

          {bothRoles && (
            <div className="ia-segmented" role="group" aria-label="Which credentials">
              {[
                ["all", "All issuers"],
                ["own", "Issued by me"]
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={scope === key}
                  className={scope === key ? "is-active" : ""}
                  onClick={() => setScope(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && <ErrorNotice title="Could not load credentials" error={error} onRetry={retry} />}
        {!error && loading && !data && <Loading label="Loading credentials…" />}

        {!error && data && records.length === 0 && (
          <EmptyState title="No credentials issued yet">
            {canIssue(roles)
              ? "Issue a credential and it will be listed here."
              : "This wallet has not issued any credentials."}
          </EmptyState>
        )}

        {!error && data && records.length > 0 && visible.length === 0 && (
          <EmptyState
            title="No matching credentials"
            action={
              <button
                type="button"
                className="ia-button ia-button--secondary"
                onClick={() => {
                  setQuery("");
                  setStatus("all");
                }}
              >
                Clear filters
              </button>
            }
          >
            Nothing matches the current search and filter.
          </EmptyState>
        )}

        {!error && visible.length > 0 && (
          <>
            <p className="ia-result-count" aria-live="polite">
              Showing {visible.length} of {records.length}
            </p>
            <CredentialTable records={visible} showIssuer={scope === "all"} />
          </>
        )}
      </Panel>
    </>
  );
}

export default function IssuedCredentialsPage() {
  return (
    <RequireRole
      allow={canListCredentials}
      title="Issued credentials"
      explanation="Credential lists are available to the contract owner and to wallets that are or were authorized issuers."
    >
      <CredentialList />
    </RequireRole>
  );
}
