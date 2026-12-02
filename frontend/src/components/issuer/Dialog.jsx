import { useEffect, useRef } from "react";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Modal dialog: keeps keyboard focus inside, closes with Escape, and returns
// focus to the element that opened it.
export default function Dialog({ title, onClose, children, actions, tone = "default" }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    box.current?.querySelector(FOCUSABLE)?.focus();

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current?.();
        return;
      }

      if (event.key !== "Tab" || !box.current) return;
      const items = [...box.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus?.();
    };
  }, []);

  return (
    <div className="ia-overlay">
      <div
        ref={box}
        className={`ia-dialog ia-dialog--${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ia-dialog-title"
      >
        <h2 id="ia-dialog-title">{title}</h2>
        <div className="ia-dialog-body">{children}</div>
        <div className="ia-dialog-actions">{actions}</div>
      </div>
    </div>
  );
}
