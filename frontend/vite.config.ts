import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The dev server forwards /api to the backend, so the browser sees one origin
 * (http://localhost:5173). That keeps the SameSite=Strict login cookie working.
 */
const apiProxy = {
  '/api': {
    target: 'http://localhost:4000',
    changeOrigin: false,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    strictPort: true,
    proxy: apiProxy,
  },
});
