
const RESULT_CONTENT = {
  valid: {
    title: "Valid credential",
    message:
      "The file matches the registered fingerprint and the credential has not been revoked.",
    icon: "✓"
  },

  mismatch: {
    title: "Document does not match",
    message:
      "This file is different from the one issued.",
    icon: "✕"
  },

  revoked: {
    title: "Credential revoked",
    message:
      "The issuer revoked this credential. Do not accept it as currently valid.",
    icon: "!"
  },

  notFound: {
    title: "Credential not found",
    message:
      "No credential with this ID exists on this network.",
    icon: "?"
  }
};

export default function ResultBanner({ result }) {
  if (!result || !RESULT_CONTENT[result]) {
    return null;
  }

  const content = RESULT_CONTENT[result];

  return (
    <div className={`result-banner result-banner--${result}`}>
      <div className="result-banner__icon">
        {content.icon}
      </div>

      <div className="result-banner__content">
        <h3>{content.title}</h3>
        <p>{content.message}</p>

        {result === "valid" && (
          <p className="result-banner__disclaimer">
            This confirms the issuer registered this exact file.
            It does not verify the academic claim itself.
          </p>
        )}
      </div>
    </div>
  );
}
