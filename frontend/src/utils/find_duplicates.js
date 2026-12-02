import { sameAddress } from "./issuer_permissions.js";

/*
  The contract refuses a reused credential ID, but it accepts the same PDF
  (same hash) again under a new ID, for the same or another student. The team
  has not decided whether that should be blocked, so the dashboard only warns.

  Limitations: only records the dashboard can list are compared (events from
  the configured start block), and a re-saved or re-exported PDF has a
  different hash, so it is not recognised as the same document.
*/
export function findDuplicates(records, { student, hash }) {
  const sameDocument = records.filter(
    (record) => record.documentHash.toLowerCase() === hash.toLowerCase()
  );

  return {
    sameStudent: sameDocument.filter((record) => sameAddress(record.studentAddress, student)),
    otherStudents: sameDocument.filter((record) => !sameAddress(record.studentAddress, student))
  };
}
