import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const css = readFileSync(fileURLToPath(new URL("./issuer.css", import.meta.url)), "utf8");

// Selectors of every normal rule (not @media, @keyframes or keyframe steps).
function selectors(source) {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const withoutKeyframes = withoutComments.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  return [...withoutKeyframes.matchAll(/([^{};]+)\{/g)]
    .map((match) => match[1].trim())
    .filter((prelude) => prelude && !prelude.startsWith("@"))
    .flatMap((prelude) => prelude.split(",").map((part) => part.trim()));
}

describe("issuer.css", () => {
  it("scopes every selector under .issuer-app", () => {
    const found = selectors(css);
    expect(found.length).toBeGreaterThan(100);
    expect(found.filter((selector) => !selector.startsWith(".issuer-app"))).toEqual([]);
  });

  it("never reuses the verification page's global class names", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const verifyClasses = [
      "page-header", "detail-row", "detail-value", "error-message", "info-message",
      "status-active", "status-revoked", "copy-button", "pdf-dropzone", "page-footer",
      "network-badge", "hash-row", "result-banner", "credential-details"
    ];
    for (const name of verifyClasses) {
      expect(rules).not.toMatch(new RegExp(`\\.${name}\\b`));
    }
  });
});
