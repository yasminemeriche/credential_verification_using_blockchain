import { Navigate, Route, Routes } from "react-router-dom";

import { IssuerProvider } from "../../context/IssuerContext.jsx";
import IssuerLayout from "./IssuerLayout.jsx";
import OverviewPage from "./OverviewPage.jsx";
import IssueCredentialPage from "./IssueCredentialPage.jsx";
import IssuedCredentialsPage from "./IssuedCredentialsPage.jsx";
import CredentialDetailsPage from "./CredentialDetailsPage.jsx";
import IssuerManagementPage from "./IssuerManagementPage.jsx";
import SettingsPage from "./SettingsPage.jsx";
import "./issuer.css";

// Everything under /issuer. App.jsx loads this file lazily, so the
// verification page never downloads or runs issuer code.
// `service` is only passed by tests; the app loads one from the configuration.
export default function IssuerApp({ service }) {
  return (
    <IssuerProvider service={service}>
      <Routes>
        <Route element={<IssuerLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="issue" element={<IssueCredentialPage />} />
          <Route path="credentials" element={<IssuedCredentialsPage />} />
          <Route path="credentials/:credentialId" element={<CredentialDetailsPage />} />
          <Route path="admin/issuers" element={<IssuerManagementPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/issuer" replace />} />
        </Route>
      </Routes>
    </IssuerProvider>
  );
}
