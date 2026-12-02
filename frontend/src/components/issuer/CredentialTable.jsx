import { Link } from "react-router-dom";
import { formatDate, shortAddress } from "../../utils/format.js";
import { StatusBadge } from "./ui.jsx";

export default function CredentialTable({ records, showIssuer = false, compact = false }) {
  return (
    <div className="ia-table-wrap">
      <table className={`ia-table ${compact ? "ia-table--compact" : ""}`}>
        <thead>
          <tr>
            <th scope="col">Title</th>
            <th scope="col">Credential ID</th>
            <th scope="col">Student wallet</th>
            {showIssuer && <th scope="col">Issuer</th>}
            <th scope="col">Issued</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.credentialId}>
              <td data-label="Title">
                <Link className="ia-table-title" to={`/issuer/credentials/${record.credentialId}`}>
                  {record.title}
                </Link>
              </td>
              <td data-label="Credential ID">
                <code className="ia-mono" title={record.credentialId}>
                  {shortAddress(record.credentialId)}
                </code>
              </td>
              <td data-label="Student">
                <code className="ia-mono" title={record.studentAddress}>
                  {shortAddress(record.studentAddress)}
                </code>
              </td>
              {showIssuer && (
                <td data-label="Issuer">
                  <code className="ia-mono" title={record.issuerAddress}>
                    {shortAddress(record.issuerAddress)}
                  </code>
                </td>
              )}
              <td data-label="Issued">{formatDate(record.issuedAt)}</td>
              <td data-label="Status">
                <StatusBadge revoked={record.revoked} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
