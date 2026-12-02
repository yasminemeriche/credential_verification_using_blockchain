import { ZeroAddress, ZeroHash, getAddress, isAddress } from "ethers";
import { isValidCredentialId } from "./credential_id.js";

// Same limit as MAX_TITLE_BYTES in CredentialRegistry.sol.
export const DEFAULT_MAX_TITLE_BYTES = 100;

const PDF_SIGNATURE = "%PDF-";
const PDF_SIGNATURE_SEARCH_BYTES = 1024;

const ok = (value) => ({ value, error: "" });
const fail = (error) => ({ value: null, error });

// Solidity counts UTF-8 bytes, not characters: "é" is 2 bytes.
export function utf8ByteLength(text) {
  return new TextEncoder().encode(text).length;
}

export function validateAddress(input, label = "Wallet address") {
  const text = (input ?? "").trim();

  if (!text) return fail(`${label} is required.`);

  // Only plain 0x addresses: names and other encodings are not accepted.
  if (!/^0x[0-9a-fA-F]{40}$/.test(text)) {
    return fail(`${label} must be 0x followed by 40 hexadecimal characters.`);
  }

  if (!isAddress(text)) {
    return fail(`${label} has an invalid checksum. Check for a typing mistake.`);
  }

  const address = getAddress(text);

  if (address === ZeroAddress) {
    return fail(`${label} cannot be the zero address.`);
  }

  return ok(address);
}

export function validateTitle(input, maxBytes = DEFAULT_MAX_TITLE_BYTES) {
  const title = (input ?? "").trim();

  if (!title) return fail("Credential title is required.");

  // A lone surrogate is not valid text and cannot be encoded as UTF-8.
  if (/\p{Surrogate}/u.test(title)) {
    return fail("Credential title contains an invalid character.");
  }

  const bytes = utf8ByteLength(title);
  if (bytes > maxBytes) {
    return fail(
      `Credential title is ${bytes} bytes; the contract allows ${maxBytes}.`
    );
  }

  if (/\S+@\S+\.\S+/.test(title)) {
    return fail(
      "Credential title looks like it contains an email address. Titles are public."
    );
  }

  return ok(title);
}

// Non-zero bytes32, used for both the document hash and the credential ID.
export function validateBytes32(input, label) {
  if (!isValidCredentialId(input)) {
    return fail(`${label} must be 0x followed by 64 hexadecimal characters.`);
  }

  if (input.toLowerCase() === ZeroHash) return fail(`${label} cannot be zero.`);

  return ok(input);
}

export async function validatePdf(file) {
  if (!file) return fail("Select the credential PDF.");

  const looksLikePdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (!looksLikePdf) return fail("The file must be a PDF.");
  if (file.size === 0) return fail("The PDF is empty.");

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const start = String.fromCharCode(
      ...bytes.subarray(0, PDF_SIGNATURE_SEARCH_BYTES)
    );

    if (!start.includes(PDF_SIGNATURE)) {
      return fail("The file is named as a PDF but its content is not a PDF.");
    }
  } catch {
    return fail("The file could not be read. Select it again.");
  }

  return ok(file);
}

// Validates the whole form. `errors` is empty when everything is valid.
export async function validateIssueForm(form, maxTitleBytes) {
  const student = validateAddress(form.student, "Student wallet address");
  const title = validateTitle(form.title, maxTitleBytes);
  const pdf = await validatePdf(form.file);

  const errors = {};
  if (student.error) errors.student = student.error;
  if (title.error) errors.title = title.error;
  if (pdf.error) errors.file = pdf.error;

  return {
    errors,
    values: { student: student.value, title: title.value, file: pdf.value }
  };
}
