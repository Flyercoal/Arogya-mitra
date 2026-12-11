import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the website runs on :5173 and forwards /api to the local API on :4000.
// After `npm run build`, the API server also serves web/dist on :4000 directly.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.API_URL || 'http://localhost:4000', changeOrigin: true } },
  },
});
