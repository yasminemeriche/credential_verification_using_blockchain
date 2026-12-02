import * as mockService from "./credentialService";
import * as realService from "./realCredentialService";

/*
  Chooses where credentials come from:
    VITE_STUDENT_SERVICE=mock   sample data, no blockchain (shown as MOCK MODE)
    anything else (default)     the deployed CredentialRegistry via MetaMask
*/
export const STUDENT_MODE =
  import.meta.env.VITE_STUDENT_SERVICE === "mock" ? "mock" : "real";

const service = STUDENT_MODE === "mock" ? mockService : realService;

export const getStudentCredentials = (studentAddress) =>
  service.getStudentCredentials(studentAddress);

export const verifyCredentialDocument = (credentialId, file, studentAddress) =>
  STUDENT_MODE === "mock"
    ? mockService.verifyCredentialDocument(credentialId, file, studentAddress)
    : realService.verifyCredentialDocument(credentialId, file);
