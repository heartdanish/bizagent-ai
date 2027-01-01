import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The /api proxy lets the frontend use a relative API path (VITE_API_URL=/api/v1)
// in GitHub Codespaces, so browser calls stay on the forwarded frontend port
// (5173) instead of hitting the separately forwarded backend port (5000),
// which Codespaces protects with private-port authentication. Local
// development without VITE_API_URL set still calls http://localhost:5000
// directly, exactly as before.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
