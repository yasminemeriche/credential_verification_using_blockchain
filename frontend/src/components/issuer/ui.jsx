import { useEffect, useRef, useState } from "react";
import { shortAddress } from "../../utils/format.js";

export function PageHeader({ eyebrow, title, description, actions, welcome = false }) {
  return (
    <header className={`ia-page-header${welcome ? " ia-page-header--welcome" : ""}`}>
      <div>
        {eyebrow && <p className="ia-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="ia-lede">{description}</p>}
      </div>
      {actions && <div className="ia-page-actions">{actions}</div>}
    </header>
  );
}

export function Panel({ title, description, actions, children, className = "" }) {
  return (
    <section className={`ia-panel ${className}`}>
      {(title || actions) && (
        <div className="ia-panel-head">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatusBadge({ revoked }) {
  return (
    <span className={`ia-badge ${revoked ? "ia-badge--revoked" : "ia-badge--active"}`}>
      {revoked ? "Revoked" : "Active"}
    </span>
  );
}

export function RoleBadge({ tone = "neutral", children }) {
  return <span className={`ia-badge ia-badge--${tone}`}>{children}</span>;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="ia-empty">
      <p className="ia-empty-title">{title}</p>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = "Loading…" }) {
  return (
    <p className="ia-loading" role="status">
      <span className="ia-spinner" aria-hidden="true" />
      {label}
    </p>
  );
}

export function ErrorNotice({ error, title = "Something went wrong", onRetry }) {
  return (
    <div className="ia-alert ia-alert--error" role="alert">
      <p className="ia-alert-title">{title}</p>
      <p>{error?.message ?? String(error)}</p>
      {onRetry && (
        <button type="button" className="ia-button ia-button--secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = "info", title, children }) {
  return (
    <div className={`ia-alert ia-alert--${tone}`}>
      {title && <p className="ia-alert-title">{title}</p>}
      {children}
    </div>
  );
}

export function CopyButton({ value, label = "Copy" }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="ia-copy" onClick={copy} aria-label={`${label}: ${value}`}>
      {copied ? "Copied" : label}
    </button>
  );
}

// Full value on wide screens, shortened on narrow ones; always copyable.
export function Mono({ value, short = false, copy = true }) {
  if (!value) return <span className="ia-muted">—</span>;

  return (
    <span className="ia-mono-wrap">
      <code className="ia-mono" title={value}>
        {short ? shortAddress(value) : value}
      </code>
      {copy && <CopyButton value={value} />}
    </span>
  );
}

export function Field({ label, htmlFor, hint, error, children, aside }) {
  return (
    <div className={`ia-field ${error ? "ia-field--invalid" : ""}`}>
      <div className="ia-field-label">
        <label htmlFor={htmlFor}>{label}</label>
        {aside}
      </div>
      {children}
      {hint && !error && (
        <p className="ia-hint" id={`${htmlFor}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="ia-field-error" id={`${htmlFor}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function DefinitionList({ rows }) {
  return (
    <dl className="ia-dl">
      {rows.map(([term, value]) => (
        <div key={term} className="ia-dl-row">
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
