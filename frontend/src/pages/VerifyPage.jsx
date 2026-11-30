import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import NetworkBadge from "../components/verify/NetworkBadge";
import CredentialIdInput from "../components/verify/CredentialIdInput";
import PdfDropzone from "../components/verify/PdfDropzone";
import ResultBanner from "../components/verify/ResultBanner";
import CredentialDetails from "../components/verify/CredentialDetails";
import HashComparison from "../components/verify/HashComparison";

import { getRecord } from "../services";
import { hashFile } from "../utils/hash_file";
import { isValidCredentialId } from "../utils/credential_id";
import { decideResult } from "../utils/decide_result";

export default function VerifyPage() {
  const { credentialId: urlCredentialId } = useParams();

  const [credentialId, setCredentialId] = useState(
    urlCredentialId || ""
  );
  const [file, setFile] = useState(null);
  const [record, setRecord] = useState(null);
  const [computedHash, setComputedHash] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function checkCredential(id, selectedFile) {
    setLoading(true);
    setError("");
    setMessage("");
    setResult(null);
    setRecord(null);
    setComputedHash(null);

    try {
      if (!isValidCredentialId(id)) {
        setError("Please enter a valid credential ID.");
        return;
      }

      // First, retrieve the credential from the blockchain.
      const blockchainRecord = await getRecord(id);

      if (!blockchainRecord) {
        setResult("notFound");
        return;
      }

      setRecord(blockchainRecord);

      // If no PDF was uploaded, show the record without
      // claiming that the document has been verified.
      if (!selectedFile) {
        if (blockchainRecord.revoked) {
          setResult("revoked");
        } else {
          setMessage(
            "Credential found. Upload the original PDF to verify its authenticity."
          );
        }
        return;
      }

      // Calculate the hash of the uploaded PDF.
      const fileHash = await hashFile(selectedFile);
      setComputedHash(fileHash);

      // Decide the final verification result.
      const verificationResult = decideResult(
        blockchainRecord,
        fileHash
      );

      setResult(verificationResult);
    } catch (err) {
      console.error("Verification failed:", err);
      setError(
        "Could not complete verification. Check that the local blockchain node is running."
      );
    } finally {
      setLoading(false);
    }
  }

  // Automatically retrieve the credential when opened
  // through a URL containing its ID.
  useEffect(() => {
    if (urlCredentialId) {
      checkCredential(urlCredentialId, null);
    }
  }, [urlCredentialId]);

  function handleIdChange(value) {
    setCredentialId(value);
    setRecord(null);
    setComputedHash(null);
    setResult(null);
    setError("");
    setMessage("");
  }

  function handleFileSelect(selectedFile) {
    setFile(selectedFile);
    setResult(null);
    setComputedHash(null);
    setError("");
    setMessage("");
  }

  function handleReset() {
    setCredentialId("");
    setFile(null);
    setRecord(null);
    setComputedHash(null);
    setResult(null);
    setError("");
    setMessage("");
  }

  return (
    <main className="verify-page">
      <header className="page-header">
        <div>
          <h1>Credential Verification</h1>
          <p>
            Verify the authenticity of an academic credential
            using the blockchain.
          </p>
        </div>

        <NetworkBadge />
      </header>

      <div className="verify-layout">
        <section className="verify-form">
          <h2>Check a credential</h2>

          <CredentialIdInput
            value={credentialId}
            onChange={handleIdChange}
            disabled={loading}
            error={error && !isValidCredentialId(credentialId) ? error : ""}
          />

          <PdfDropzone
            file={file}
            onFileSelect={handleFileSelect}
            disabled={loading}
          />

          <button
            type="button"
            className="verify-button"
            disabled={loading || !isValidCredentialId(credentialId)}
            onClick={() => checkCredential(credentialId, file)}
          >
            {loading
              ? "Checking..."
              : file
                ? "Verify document"
                : "Check credential"}
          </button>

          {error && isValidCredentialId(credentialId) && (
            <p className="error-message">{error}</p>
          )}
        </section>

        <section className="verification-results">
          <h2>Verification result</h2>

          {!record && !result && !loading && (
            <p className="empty-message">
              Enter a credential ID to start verification.
            </p>
          )}

          {loading && (
            <p className="loading-message">
              Retrieving credential information...
            </p>
          )}

          {message && (
            <p className="info-message">{message}</p>
          )}

          {result && <ResultBanner result={result} />}

          {record && (
            <>
              <CredentialDetails record={record} />

              {computedHash && (
                <HashComparison
                  onChainHash={record.documentHash}
                  computedHash={computedHash}
                />
              )}
            </>
          )}

          {(record || result === "notFound") && (
            <button
              type="button"
              className="reset-button"
              onClick={handleReset}
              disabled={loading}
            >
              Verify another credential
            </button>
          )}
        </section>
      </div>

      <footer className="page-footer">
        <p>
          This page provides public, read-only credential verification.
          Original documents are not stored on the blockchain.
        </p>
      </footer>
    </main>
  );
}
