import { useRef, useState } from "react";

export default function PdfDropzone({
  file,
  onFileSelect,
  disabled = false
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function handleFile(selectedFile) {
    if (!selectedFile) return;

    const isPdf =
      selectedFile.type === "application/pdf" ||
      selectedFile.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setError("Please select a PDF file.");
      return;
    }

    setError("");
    onFileSelect(selectedFile);
  }

  function handleInputChange(event) {
    handleFile(event.target.files[0]);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);

    if (disabled) return;

    handleFile(event.dataTransfer.files[0]);
  }

  function removeFile() {
    setError("");
    onFileSelect(null);
  }

  const fileSize = file
    ? (file.size / 1024).toFixed(1) + " KB"
    : "";

  return (
    <div className="form-group">
      <label>Upload credential PDF</label>

      <div
        className={`pdf-dropzone ${dragging ? "dragging" : ""} ${
          disabled ? "disabled" : ""
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleInputChange}
          disabled={disabled}
          hidden
        />

        {file ? (
          <div className="selected-file">
            <div>
              <strong>{file.name}</strong>
              <p>{fileSize}</p>
            </div>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                removeFile();
              }}
              disabled={disabled}
            >
              Remove
            </button>
          </div>
        ) : (
          <div className="dropzone-content">
            <strong>Choose a PDF or drag it here</strong>
            <p>PDF files only</p>
          </div>
        )}
      </div>

      {error && (
        <p className="field-error">{error}</p>
      )}

      <p className="field-hint">
        Your PDF stays in your browser. Only its fingerprint is calculated.
      </p>
    </div>
  );
}
