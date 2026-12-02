import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // frontend/ (verification and issuer pages) uses 5173; QR links point there.
  server: { port: 5174 },
})
