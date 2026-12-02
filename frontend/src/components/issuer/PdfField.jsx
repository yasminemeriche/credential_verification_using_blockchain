import { useRef } from "react";

// Keyboard-accessible PDF picker. Validation happens when the form is submitted.
export default function PdfField({ id, file, onChange, disabled, error }) {
  const input = useRef(null);

  function choose(selected) {
    if (selected) onChange(selected);
  }

  return (
    <div
      className={`ia-file ${error ? "ia-file--invalid" : ""}`}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled) choose(event.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        id={id}
        type="file"
        accept=".pdf,application/pdf"
        className="ia-file-input"
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        onChange={(event) => {
          choose(event.target.files[0]);
          event.target.value = "";
        }}
      />

      {file ? (
        <div className="ia-file-chosen">
          <div>
            <p className="ia-file-name">{file.name}</p>
            <p className="ia-muted">{(file.size / 1024).toFixed(1)} KB</p>
          </div>
          <div className="ia-file-actions">
            <button
              type="button"
              className="ia-button ia-button--secondary"
              disabled={disabled}
              onClick={() => input.current?.click()}
            >
              Replace
            </button>
            <button
              type="button"
              className="ia-button ia-button--ghost"
              disabled={disabled}
              onClick={() => onChange(null)}
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="ia-file-empty">
          <p>Drop the PDF here, or</p>
          <button
            type="button"
            className="ia-button ia-button--secondary"
            disabled={disabled}
            onClick={() => input.current?.click()}
          >
            Choose PDF
          </button>
        </div>
      )}
    </div>
  );
}
