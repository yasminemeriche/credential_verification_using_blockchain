import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useIssuer, useIssuerData, useTransaction } from "../../context/IssuerContext.jsx";
import Dialog from "../../components/issuer/Dialog.jsx";
import TransactionStatus from "../../components/issuer/TransactionStatus.jsx";
import {
  DefinitionList,
  EmptyState,
  ErrorNotice,
  Loading,
  Mono,
  Notice,
  PageHeader,
  Panel,
  StatusBadge
} from "../../components/issuer/ui.jsx";
import { isValidCredentialId } from "../../utils/credential_id.js";
import { formatDate } from "../../utils/format.js";
import { canRevoke, sameAddress } from "../../utils/issuer_permissions.js";

function revokeExplanation(record, account, roles) {
  if (record.revoked) return "This credential has already been revoked.";
  if (roles.isOwner) return "As contract owner you can revoke any credential.";
  if (sameAddress(record.issuerAddress, account)) {
    return roles.isAuthorizedIssuer
      ? "You issued this credential and are still authorized, so you can revoke it."
      : "You issued this credential, but your issuer authorization was removed. Only the contract owner can revoke it now.";
  }
  return "Only the contract owner, or the original issuer while still authorized, can revoke this credential.";
}

function Details({ credentialId }) {
  const { account, roles, mode, busy } = useIssuer();
  const { loading, data: record, error, retry } = useIssuerData(
    (service) => service.getCredential(credentialId),
    [credentialId]
  );
  const { transaction, run, running } = useTransaction();
  const [confirming, setConfirming] = useState(false);

  if (error) return <ErrorNotice title="Could not load the credential" error={error} onRetry={retry} />;
  if (loading && !record) return <Loading label="Loading credential…" />;

  if (!record) {
    return (
      <Panel>
        <EmptyState
          title="Credential not found"
          action={
            <Link className="ia-button ia-button--secondary" to="/issuer/credentials">
              Back to credentials
            </Link>
          }
        >
          No credential with this ID exists{mode === "mock" ? " in the mock data" : " in the registry"}.
        </EmptyState>
      </Panel>
    );
  }

  const allowed = canRevoke(record, account, roles);
  const verifyUrl = `${window.location.origin}/verify/${record.credentialId}`;

  async function revoke() {
    setConfirming(false);
    await run((service, onStatus) => service.revokeCredential(record.credentialId, onStatus));
  }

  return (
    <>
      <PageHeader
        eyebrow="Credential"
        title={record.title}
        actions={<StatusBadge revoked={record.revoked} />}
      />

      <Panel title="Registered record" description="These fields are stored on-chain and cannot be edited.">
        <DefinitionList
          rows={[
            ["Credential ID", <Mono key="id" value={record.credentialId} />],
            ["Title", record.title],
            ["Student wallet", <Mono key="s" value={record.studentAddress} />],
            ["Issuer wallet", <Mono key="i" value={record.issuerAddress} />],
            ["Document hash (Keccak-256)", <Mono key="h" value={record.documentHash} />],
            ["Issued", `${formatDate(record.issuedAt)} (Unix ${record.issuedAt})`],
            ["Status", <StatusBadge key="st" revoked={record.revoked} />]
          ]}
        />
      </Panel>

      <Panel title="Public verification">
        <p className="ia-muted">
          Anyone can check this credential and compare a PDF against its hash.
        </p>
        <Mono value={verifyUrl} />
        {mode === "mock" && (
          <p className="ia-hint">
            Mock record: the verification page reads the real blockchain and will not find it.
          </p>
        )}
      </Panel>

      <Panel title="Revocation" className={allowed ? "ia-danger-zone" : ""}>
        <p>{revokeExplanation(record, account, roles)}</p>

        {allowed && (
          <>
            <p className="ia-muted">
              Revocation is permanent. The record stays on-chain and is marked as
              revoked; it cannot be reactivated.
            </p>
            <button
              type="button"
              className="ia-button ia-button--danger"
              disabled={running || busy}
              onClick={() => setConfirming(true)}
            >
              Revoke credential
            </button>
          </>
        )}

        <TransactionStatus transaction={transaction} />

        {transaction.state === "confirmed" && (
          <Notice tone="success" title="Credential revoked">
            <p>Verifiers will now see this credential as revoked.</p>
          </Notice>
        )}
      </Panel>

      {confirming && (
        <Dialog
          title="Revoke this credential?"
          tone="danger"
          onClose={() => setConfirming(false)}
          actions={
            <>
              <button type="button" className="ia-button ia-button--secondary" onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <button type="button" className="ia-button ia-button--danger" onClick={revoke}>
                Revoke permanently
              </button>
            </>
          }
        >
          <p>
            <strong>{record.title}</strong>
          </p>
          <p className="ia-mono-block">{record.credentialId}</p>
          <p>
            This cannot be undone. A corrected credential must be issued as a new
            record with a new ID.
          </p>
        </Dialog>
      )}
    </>
  );
}

export default function CredentialDetailsPage() {
  const { credentialId } = useParams();

  return (
    <>
      <p className="ia-breadcrumb">
        <Link to="/issuer/credentials">Issued credentials</Link> / Details
      </p>
      {isValidCredentialId(credentialId) ? (
        <Details credentialId={credentialId} />
      ) : (
        <Panel>
          <EmptyState title="Invalid credential ID">
            A credential ID is 0x followed by 64 hexadecimal characters.
          </EmptyState>
        </Panel>
      )}
    </>
  );
}
