import { Link } from "react-router-dom";
import { useIssuer } from "../../context/IssuerContext.jsx";
import { describeRole } from "../../utils/issuer_permissions.js";
import { PageHeader, Panel } from "./ui.jsx";

// Shows a page only to wallets with the right role. This is for clarity only:
// the contract or mock service still checks every transaction.
export default function RequireRole({ allow, title, explanation, children }) {
  const { roles } = useIssuer();

  if (allow(roles)) return children;

  return (
    <>
      <PageHeader eyebrow="Access" title={title} />
      <Panel className="ia-denied">
        <p className="ia-denied-title">This page is not available to your wallet.</p>
        <p>
          Your wallet is: <strong>{describeRole(roles)}</strong>.
        </p>
        <p>{explanation}</p>
        <Link className="ia-button ia-button--secondary" to="/issuer">
          Back to overview
        </Link>
      </Panel>
    </>
  );
}
