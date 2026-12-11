import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const backend = 'http://localhost:8080';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: backend, changeOrigin: false },
      '/mcp': { target: backend },
      '/.well-known': { target: backend },
      '/healthz': { target: backend },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
