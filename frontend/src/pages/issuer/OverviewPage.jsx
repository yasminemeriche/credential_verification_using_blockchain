import { Link } from "react-router-dom";

import { useIssuer, useIssuerData } from "../../context/IssuerContext.jsx";
import CredentialTable from "../../components/issuer/CredentialTable.jsx";
import {
  EmptyState,
  ErrorNotice,
  Loading,
  Notice,
  PageHeader,
  Panel,
  RoleBadge
} from "../../components/issuer/ui.jsx";
import { countCredentials } from "../../utils/filter_credentials.js";
import {
  canIssue,
  canListCredentials,
  canManageIssuers
} from "../../utils/issuer_permissions.js";

function RoleSummary({ roles }) {
  return (
    <div className="ia-roles">
      <RoleBadge tone={roles.isOwner ? "navy" : "neutral"}>
        Contract owner: {roles.isOwner ? "yes" : "no"}
      </RoleBadge>
      <RoleBadge tone={roles.isAuthorizedIssuer ? "navy" : "neutral"}>
        Authorized issuer: {roles.isAuthorizedIssuer ? "yes" : "no"}
      </RoleBadge>
      {roles.isRemovedIssuer && <RoleBadge tone="warning">Issuer access removed</RoleBadge>}
    </div>
  );
}

export default function OverviewPage() {
  const { account, roles } = useIssuer();
  const listing = canListCredentials(roles);
  // The owner may revoke anything, so it sees the whole registry.
  const scope = roles.isOwner ? "all" : "own";

  const { loading, data, error, retry } = useIssuerData(
    (service) =>
      listing
        ? service.listCredentials(scope === "all" ? {} : { issuer: account })
        : Promise.resolve([]),
    [account, scope, listing]
  );

  const counts = countCredentials(data ?? []);

  return (
    <>
      <PageHeader
        welcome
        eyebrow="Overview"
        title="Credential issuance"
        description="Register academic credentials on the blockchain and manage their status."
        actions={
          canIssue(roles) && (
            <Link to="/issuer/issue" className="ia-button">
              Issue credential
            </Link>
          )
        }
      />

      <Panel title="Your access">
        <RoleSummary roles={roles} />

        {!listing && (
          <Notice tone="info" title="This wallet has no issuer permissions">
            <p>
              Only wallets authorized by the contract owner can issue
              credentials. Ask the owner to authorize this wallet, or connect a
              different one.
            </p>
          </Notice>
        )}

        {roles.isRemovedIssuer && (
          <Notice tone="warning" title="Your issuer authorization was removed">
            <p>
              You can no longer issue credentials or revoke the ones you
              issued. They remain valid; only the contract owner can revoke
              them now. If the owner authorizes this wallet again, your
              revocation rights return.
            </p>
          </Notice>
        )}

        {roles.isOwner && !roles.isAuthorizedIssuer && (
          <Notice tone="info">
            <p>
              The contract owner is not automatically an issuer. To issue
              credentials from this wallet, authorize it on the issuer
              management page.
            </p>
          </Notice>
        )}
      </Panel>

      {listing && (
        <>
          {error ? (
            <ErrorNotice title="Could not load credentials" error={error} onRetry={retry} />
          ) : (
            <section className="ia-stats" aria-label="Credential totals">
              {[
                ["Total", counts.total],
                ["Active", counts.active],
                ["Revoked", counts.revoked]
              ].map(([label, value]) => (
                <div key={label} className="ia-stat">
                  <p className="ia-stat-label">{label}</p>
                  <p className="ia-stat-value">{loading && !data ? "—" : value}</p>
                </div>
              ))}
              <p className="ia-stats-scope">
                {scope === "all" ? "All credentials in the registry" : "Credentials issued by this wallet"}
              </p>
            </section>
          )}

          <Panel
            title="Recent issuance"
            actions={
              <Link to="/issuer/credentials" className="ia-link">
                View all
              </Link>
            }
          >
            {loading && !data && <Loading />}
            {data && data.length === 0 && (
              <EmptyState
                title="No credentials yet"
                action={
                  canIssue(roles) && (
                    <Link to="/issuer/issue" className="ia-button ia-button--secondary">
                      Issue the first credential
                    </Link>
                  )
                }
              >
                Credentials issued {scope === "all" ? "in this registry" : "by this wallet"} will appear here.
              </EmptyState>
            )}
            {data && data.length > 0 && (
              <CredentialTable records={data.slice(0, 5)} showIssuer={scope === "all"} compact />
            )}
          </Panel>
        </>
      )}

      <Panel title="Quick actions">
        <ul className="ia-actions">
          {canIssue(roles) && (
            <li>
              <Link to="/issuer/issue">Issue a credential</Link>
              <span>Hash a PDF and register it for a student wallet.</span>
            </li>
          )}
          {listing && (
            <li>
              <Link to="/issuer/credentials">Review issued credentials</Link>
              <span>Search, inspect and revoke credentials.</span>
            </li>
          )}
          {canManageIssuers(roles) && (
            <li>
              <Link to="/issuer/admin/issuers">Manage issuers</Link>
              <span>Authorize or remove issuer wallets.</span>
            </li>
          )}
          <li>
            <Link to="/issuer/settings">Network and wallet</Link>
            <span>Check the connected wallet, network and contract.</span>
          </li>
        </ul>
      </Panel>
    </>
  );
}
