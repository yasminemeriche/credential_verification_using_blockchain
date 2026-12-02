// status: "all" | "active" | "revoked". The query matches the ID or the title.
export function filterCredentials(records, { query = "", status = "all" } = {}) {
  const text = query.trim().toLowerCase();

  return records.filter((record) => {
    if (status === "active" && record.revoked) return false;
    if (status === "revoked" && !record.revoked) return false;

    return (
      !text ||
      record.credentialId.toLowerCase().includes(text) ||
      record.title.toLowerCase().includes(text)
    );
  });
}

export function countCredentials(records) {
  const revoked = records.filter((record) => record.revoked).length;
  return { total: records.length, active: records.length - revoked, revoked };
}
