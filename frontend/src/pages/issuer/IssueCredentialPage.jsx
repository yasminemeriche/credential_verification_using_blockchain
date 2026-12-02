import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useIssuer, useTransaction } from "../../context/IssuerContext.jsx";
import RequireRole from "../../components/issuer/RequireRole.jsx";
import PdfField from "../../components/issuer/PdfField.jsx";
import TransactionStatus from "../../components/issuer/TransactionStatus.jsx";
import {
  DefinitionList,
  ErrorNotice,
  Field,
  Mono,
  Notice,
  PageHeader,
  Panel
} from "../../components/issuer/ui.jsx";
import { hashFile } from "../../utils/hash_file.js";
import { generateUniqueCredentialId } from "../../utils/random_credential_id.js";
import { canIssue } from "../../utils/issuer_permissions.js";
import { findDuplicates } from "../../utils/find_duplicates.js";
import {
  DEFAULT_MAX_TITLE_BYTES,
  utf8ByteLength,
  validateBytes32,
  validateIssueForm
} from "../../utils/validate_issue_form.js";

const EMPTY_FORM = { student: "", title: "", file: null };

function DuplicateList({ records }) {
  return (
    <ul className="ia-duplicates">
      {records.map((record) => (
        <li key={record.credentialId}>
          <Link to={`/issuer/credentials/${record.credentialId}`}>{record.title}</Link>
          {" · "}
          {record.revoked ? "revoked" : "active"}
        </li>
      ))}
    </ul>
  );
}
const FIELD_ORDER = ["student", "title", "file"];

function Steps({ step }) {
  const steps = [
    ["form", "Details"],
    ["review", "Review and sign"],
    ["done", "Registered"]
  ];
  const current = steps.findIndex(([key]) => key === step);

  return (
    <ol className="ia-steps" aria-label="Progress">
      {steps.map(([key, label], index) => (
        <li
          key={key}
          className={index < current ? "is-done" : index === current ? "is-current" : ""}
          aria-current={index === current ? "step" : undefined}
        >
          <span className="ia-step-number">{index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

function IssueForm() {
  const { service, account, contractInfo, mode, busy } = useIssuer();
  const maxBytes = contractInfo?.maxTitleBytes ?? DEFAULT_MAX_TITLE_BYTES;

  const [step, setStep] = useState("form");
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState(null);
  const [draft, setDraft] = useState(null);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const { transaction, run, reset, running } = useTransaction();
  const formRef = useRef(null);
  const [focusField, setFocusField] = useState(null);

  // Inputs are disabled while hashing, so focus the first invalid one only
  // after they are enabled again.
  useEffect(() => {
    if (focusField && !preparing) {
      formRef.current?.querySelector(`#ia-${focusField}`)?.focus();
      setFocusField(null);
    }
  }, [focusField, preparing]);

  const titleBytes = utf8ByteLength(form.title.trim());

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  async function prepare(event) {
    event.preventDefault();
    setPrepareError(null);
    setPreparing(true);

    try {
      const { errors: found, values } = await validateIssueForm(form, maxBytes);
      setErrors(found);

      const firstInvalid = FIELD_ORDER.find((field) => found[field]);
      if (firstInvalid) {
        setFocusField(firstInvalid);
        return;
      }

      // The exact PDF bytes are hashed in the browser; the file is never uploaded.
      const hash = await hashFile(values.file);
      const hashCheck = validateBytes32(hash, "Document hash");
      if (hashCheck.error) throw new Error(hashCheck.error);

      const id = await generateUniqueCredentialId((candidate) =>
        service.credentialExists(candidate)
      );

      // The contract accepts the same document again under a new ID, so warn
      // instead of blocking until the team agrees on a policy.
      const duplicates = findDuplicates(await service.listCredentials(), {
        student: values.student,
        hash
      });

      setDraft({ ...values, hash, id, duplicates });
      setPrivacyConfirmed(false);
      reset();
      setStep("review");
    } catch (error) {
      setPrepareError(error);
    } finally {
      setPreparing(false);
    }
  }

  async function submit() {
    const receipt = await run((issuerService, onStatus) =>
      issuerService.issueCredential(
        { id: draft.id, student: draft.student, hash: draft.hash, title: draft.title },
        onStatus
      )
    );
    if (receipt) setStep("done");
  }

  function startOver() {
    setForm(EMPTY_FORM);
    setErrors({});
    setDraft(null);
    reset();
    setStep("form");
  }

  const verifyUrl = draft ? `${window.location.origin}/verify/${draft.id}` : "";

  return (
    <>
      <PageHeader
        eyebrow="Issuance"
        title="Issue a credential"
        description="Register the fingerprint of a credential PDF for a student wallet."
      />
      <Steps step={step} />

      {step === "form" && (
        <Panel>
          <form ref={formRef} className="ia-form" onSubmit={prepare} noValidate>
            <Field
              label="Student wallet address"
              htmlFor="ia-student"
              hint="The wallet that will hold the credential. Check it carefully: a credential cannot be moved."
              error={errors.student}
            >
              <input
                id="ia-student"
                className="ia-input ia-input--mono"
                value={form.student}
                onChange={(event) => update("student", event.target.value)}
                placeholder="0x…"
                autoComplete="off"
                spellCheck="false"
                aria-invalid={Boolean(errors.student)}
                aria-describedby={errors.student ? "ia-student-error" : "ia-student-hint"}
                disabled={preparing}
              />
            </Field>

            <Field
              label="Credential title"
              htmlFor="ia-title"
              hint='A generic course or programme name, such as "Machine Learning Course". It is public: no names, emails, student numbers or grades.'
              error={errors.title}
              aside={
                <span className={`ia-counter ${titleBytes > maxBytes ? "is-over" : ""}`}>
                  {titleBytes} / {maxBytes} bytes
                </span>
              }
            >
              <input
                id="ia-title"
                className="ia-input"
                value={form.title}
                onChange={(event) => update("title", event.target.value)}
                autoComplete="off"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "ia-title-error" : "ia-title-hint"}
                disabled={preparing}
              />
            </Field>

            <Field
              label="Credential PDF"
              htmlFor="ia-file"
              hint="The PDF stays in your browser. Only its Keccak-256 fingerprint is registered."
              error={errors.file}
            >
              <PdfField
                id="ia-file"
                file={form.file}
                onChange={(file) => update("file", file)}
                disabled={preparing}
                error={errors.file}
              />
            </Field>

            {prepareError && <ErrorNotice title="Could not prepare the credential" error={prepareError} />}

            <div className="ia-form-actions">
              <button type="submit" className="ia-button" disabled={preparing || busy}>
                {preparing ? "Hashing and checking…" : "Continue to review"}
              </button>
            </div>
          </form>
        </Panel>
      )}

      {step === "review" && draft && (
        <Panel title="Review before signing" description="These values will be written to the blockchain and cannot be changed afterwards.">
          <DefinitionList
            rows={[
              ["Student wallet", <Mono key="s" value={draft.student} />],
              ["Title", draft.title],
              ["PDF file", `${draft.file.name} (${(draft.file.size / 1024).toFixed(1)} KB, stays in your browser)`],
              ["Document hash (Keccak-256)", <Mono key="h" value={draft.hash} />],
              ["Credential ID (random 32 bytes)", <Mono key="i" value={draft.id} />],
              ["Issuer (your wallet)", <Mono key="a" value={account} />]
            ]}
          />

          {draft.duplicates.sameStudent.length > 0 && (
            <Notice tone="warning" title="This student already has a credential for this exact PDF">
              <p>
                The same document hash is already registered for this student wallet:
              </p>
              <DuplicateList records={draft.duplicates.sameStudent} />
              <p>
                The contract allows issuing it again under a new ID, and this
                dashboard does not block it. Continue only if a second record
                is really intended.
              </p>
            </Notice>
          )}

          {draft.duplicates.otherStudents.length > 0 && (
            <Notice tone="warning" title="This exact PDF is registered for another student">
              <p>The same document hash is registered for a different wallet:</p>
              <DuplicateList records={draft.duplicates.otherStudents} />
              <p>Check that you selected the right PDF.</p>
            </Notice>
          )}

          <p className="ia-hint">
            Duplicate check: compares the exact PDF hash with every credential
            this dashboard can list. A re-saved copy of the same certificate has
            a different hash and is not detected.
          </p>

          <label className="ia-check">
            <input
              type="checkbox"
              checked={privacyConfirmed}
              onChange={(event) => setPrivacyConfirmed(event.target.checked)}
              disabled={running}
            />
            <span>
              I confirm the title contains no personal information. On-chain data is public and permanent.
            </span>
          </label>

          <TransactionStatus transaction={transaction} />

          <div className="ia-form-actions">
            <button
              type="button"
              className="ia-button ia-button--secondary"
              onClick={() => {
                reset();
                setStep("form");
              }}
              disabled={running}
            >
              Back
            </button>
            <button
              type="button"
              className="ia-button"
              onClick={submit}
              disabled={!privacyConfirmed || running || (busy && !running)}
            >
              {running
                ? "Submitting…"
                : transaction.state === "rejected" || transaction.state === "failed"
                  ? "Try again"
                  : mode === "mock"
                    ? "Sign and issue (simulated)"
                    : "Sign and issue"}
            </button>
          </div>
        </Panel>
      )}

      {step === "done" && draft && (
        <Panel title="Credential registered" className="ia-success">
          <Notice tone="success">
            <p>
              {mode === "mock"
                ? "The credential was added to the mock data. Nothing was written to a blockchain."
                : "The credential is now on the blockchain."}{" "}
              Give the student the original PDF; it is not stored anywhere by this system.
            </p>
          </Notice>

          <DefinitionList
            rows={[
              ["Credential ID", <Mono key="i" value={draft.id} />],
              ["Verification link", <Mono key="u" value={verifyUrl} />],
              ["Document hash", <Mono key="h" value={draft.hash} />]
            ]}
          />

          {mode === "mock" && (
            <p className="ia-hint">
              The verification page reads the real blockchain, so it will not find this mock credential.
            </p>
          )}

          <TransactionStatus transaction={transaction} />

          <div className="ia-form-actions">
            <Link className="ia-button ia-button--secondary" to={`/issuer/credentials/${draft.id}`}>
              View credential
            </Link>
            <button type="button" className="ia-button" onClick={startOver}>
              Issue another
            </button>
          </div>
        </Panel>
      )}
    </>
  );
}

export default function IssueCredentialPage() {
  return (
    <RequireRole
      allow={canIssue}
      title="Issue a credential"
      explanation="Only wallets currently authorized by the contract owner can issue credentials. The contract owner is not an issuer unless it authorizes itself."
    >
      <IssueForm />
    </RequireRole>
  );
}
