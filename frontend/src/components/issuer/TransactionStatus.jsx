import { useIssuer } from "../../context/IssuerContext.jsx";

const STEPS = [
  ["checking", "Checking with the contract"],
  ["awaiting-signature", "Waiting for wallet confirmation"],
  ["pending", "Transaction pending"],
  ["confirmed", "Confirmed"]
];

const ORDER = STEPS.map(([key]) => key);

export default function TransactionStatus({ transaction }) {
  const { mode } = useIssuer();
  const { state, transactionHash, blockNumber, error } = transaction;

  if (state === "idle") return null;

  const failed = state === "failed" || state === "rejected";
  const reached = failed
    ? ORDER.indexOf(transactionHash ? "pending" : "awaiting-signature")
    : ORDER.indexOf(state);

  return (
    <div
      className={`ia-tx ${failed ? "ia-tx--failed" : ""}`}
      role="status"
      aria-live="polite"
    >
      <p className="ia-tx-title">
        {mode === "mock" ? "Simulated transaction" : "Transaction"}
        {state === "confirmed" && " confirmed"}
        {state === "rejected" && " rejected"}
        {state === "failed" && " failed"}
      </p>

      <ol className="ia-tx-steps">
        {STEPS.map(([key, label], index) => {
          let className = "ia-tx-step";
          if (index < reached || state === "confirmed") className += " is-done";
          else if (index === reached && !failed) className += " is-current";
          else if (index === reached && failed) className += " is-failed";
          return (
            <li key={key} className={className}>
              {label}
            </li>
          );
        })}
      </ol>

      {failed && error && <p className="ia-tx-error">{error.message}</p>}

      {transactionHash && (
        <p className="ia-tx-meta">
          {mode === "mock" ? "Simulated reference" : "Transaction hash"}:{" "}
          <code className="ia-mono">{transactionHash}</code>
          {blockNumber != null && <> · {mode === "mock" ? "simulated block" : "block"} {blockNumber}</>}
        </p>
      )}
    </div>
  );
}
