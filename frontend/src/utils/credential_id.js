
export const isValidCredentialId = (id) =>
  /^0x[0-9a-fA-F]{64}$/.test(id ?? "");
