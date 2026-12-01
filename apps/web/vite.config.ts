import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  const { PORT = '4000' } = loadEnv(mode, repositoryRoot, 'PORT');

  return {
    plugins: [react(), tailwindcss()],
    // Same origin in development, so no cross-origin configuration is needed
    server: { proxy: { '/api': `http://127.0.0.1:${PORT}` } },
    test: { environment: 'jsdom' },
  };
});
