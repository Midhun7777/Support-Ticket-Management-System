import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiServiceTarget =
  process.env.APP_SERVICE_URL ||
  process.env.APP_URL ||
  process.env.API_URL ||
  'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Vercel Services injects APP_SERVICE_URL on the `frontend` service when
      // run through `vercel dev`; keep localhost only as a non-Vercel fallback.
      '/api': apiServiceTarget,
    },
  },
  build: { outDir: 'dist' },
});
