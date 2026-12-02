import { useRef, useState } from "react";
import { verifyCredentialDocument } from "../services";
import { describeError } from "../utils/errors";

const RESULTS = {
  valid: {
    title: "Valid credential",
    text: "This PDF matches the registered fingerprint and the credential is not revoked.",
  },
  mismatch: {
    title: "Document does not match",
    text: "This PDF is different from the file that was issued.",
  },
  revoked: {
    title: "Credential revoked",
    text: "The issuer revoked this credential. It is no longer valid.",
  },
  notFound: {
    title: "Credential not found",
    text: "No credential with this ID exists on this network.",
  },
};

// Lets the student check a PDF against one of their credentials, with the
// same rules as the public verification page. The PDF never leaves the browser.
export default function CredentialVerifier({ credentialId, account }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [error, setError] = useState("");

  function choose(selected) {
    setOutcome(null);
    setError("");
    if (!selected) return;
    const isPdf =
      selected.type === "application/pdf" || selected.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setFile(null);
      setError("Please select a PDF file.");
      return;
    }
    setFile(selected);
  }

  async function verify() {
    setChecking(true);
    setError("");
    setOutcome(null);
    try {
      setOutcome(await verifyCredentialDocument(credentialId, file, account));
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setChecking(false);
    }
  }

  const result = outcome && RESULTS[outcome.result];

  return (
    <div className="verify-panel">
      <p className="verify-panel-title">Check a PDF against this credential</p>

      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        className="verify-file-input"
        aria-label="Credential PDF to verify"
        onChange={(event) => {
          choose(event.target.files[0]);
          event.target.value = "";
        }}
      />

      <div className="verify-actions">
        <button type="button" className="qr-button" onClick={() => input.current?.click()} disabled={checking}>
          {file ? "Change PDF" : "Choose PDF"}
        </button>
        <button type="button" className="verify-button-small" onClick={verify} disabled={!file || checking}>
          {checking ? "Checking..." : "Verify"}
        </button>
      </div>

      {file && <p className="verify-file-name">{file.name}</p>}

      {error && <div className="error-message">{error}</div>}

      {result && (
        <div className={`verify-result verify-result--${outcome.result}`} role="status">
          <strong>{result.title}</strong>
          <p>{result.text}</p>
          <p className="verify-hash" title={outcome.computedHash}>
            PDF fingerprint: {outcome.computedHash.slice(0, 10)}...{outcome.computedHash.slice(-8)}
          </p>
        </div>
      )}

      <p className="verify-note">Your PDF stays in your browser. Only its fingerprint is calculated.</p>
    </div>
  );
}
