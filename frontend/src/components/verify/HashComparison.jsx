function CopyButton({ value }) {
  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
    } catch (error) {
      console.error("Could not copy hash:", error);
    }
  }

  return (
    <button
      type="button"
      className="copy-button"
      onClick={copyValue}
      title="Copy hash"
    >
      Copy
    </button>
  );
}

export default function HashComparison({ onChainHash, computedHash }) {
  if (!onChainHash || !computedHash) return null;

  const hashesMatch =
    onChainHash.toLowerCase() === computedHash.toLowerCase();

  return (
    <section className="hash-comparison">
      <h3>Document hash comparison</h3>

      <div className="hash-row">
        <div className="hash-heading">
          <strong>Blockchain hash</strong>
          <CopyButton value={onChainHash} />
        </div>
        <code>{onChainHash}</code>
      </div>

      <div className="hash-row">
        <div className="hash-heading">
          <strong>Uploaded document hash</strong>
          <CopyButton value={computedHash} />
        </div>
        <code>{computedHash}</code>
      </div>

      <p className={hashesMatch ? "hash-match" : "hash-mismatch"}>
        {hashesMatch
          ? "✓ The hashes match."
          : "✕ The hashes do not match."}
      </p>
    </section>
  );
}
