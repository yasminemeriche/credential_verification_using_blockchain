import { isValidCredentialId } from "../../utils/credential_id.js";

export default function CredentialIdInput({
  value,
  onChange,
  disabled = false,
  error = ""
}) {
  const hasValue = value.trim().length > 0;
  const isInvalid = hasValue && !isValidCredentialId(value);

  return (
    <div className="form-group">
      <label htmlFor="credential-id">
        Credential ID
      </label>

      <input
        id="credential-id"
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0x..."
        disabled={disabled}
        autoComplete="off"
        spellCheck="false"
        className="credential-id-input"
      />

      <p className="field-hint">
        Enter the 66-character hexadecimal credential ID (including 0x).
      </p>

      {error && (
        <p className="field-error">{error}</p>
      )}

      {!error && isInvalid && (
        <p className="field-error">
          Invalid credential ID format.
        </p>
      )}
    </div>
  );
}
