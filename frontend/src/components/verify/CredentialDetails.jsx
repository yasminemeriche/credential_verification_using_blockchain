import { issuerName } from "../../config/issuers.js";
import { shortAddress, formatDate } from "../../utils/format.js";

function CopyButton({ value }) {
  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
    } catch (error) {
      console.error("Could not copy value:", error);
    }
  }

  return (
    <button
      type="button"
      className="copy-button"
      onClick={copyValue}
      aria-label="Copy address"
      title="Copy address"
    >
      Copy
    </button>
  );
}

export default function CredentialDetails({ record }) {
  if (!record) return null;

  return (
    <section className="credential-details">
      <h3>Credential details</h3>

      <div className="detail-row">
        <span>Title</span>
        <strong>{record.title}</strong>
      </div>

      <div className="detail-row">
        <span>Issuer</span>
        <div className="detail-value">
          <strong>{issuerName(record.issuerAddress)}</strong>
          <span>{shortAddress(record.issuerAddress)}</span>
          <CopyButton value={record.issuerAddress} />
        </div>
      </div>

      <div className="detail-row">
        <span>Student wallet</span>
        <div className="detail-value">
          <span>{shortAddress(record.studentAddress)}</span>
          <CopyButton value={record.studentAddress} />
        </div>
      </div>

      <div className="detail-row">
        <span>Issue date</span>
        <strong>{formatDate(record.issuedAt)}</strong>
      </div>

      <div className="detail-row">
        <span>Status</span>
        <strong className={record.revoked ? "status-revoked" : "status-active"}>
          {record.revoked ? "Revoked" : "Active"}
        </strong>
      </div>
    </section>
  );
}
