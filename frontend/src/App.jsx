
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import VerifyPage from "./pages/VerifyPage";

// Issuer dashboard: loaded only when someone opens /issuer.
const IssuerApp = lazy(() => import("./pages/issuer/IssuerApp.jsx"));

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/verify" replace />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route
          path="/verify/:credentialId"
          element={<VerifyPage />}
        />
        <Route
          path="/issuer/*"
          element={
            <Suspense fallback={<p style={{ padding: 24 }}>Loading issuer dashboard…</p>}>
              <IssuerApp />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/verify" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
