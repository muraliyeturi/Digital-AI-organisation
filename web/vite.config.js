import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: { proxy: { '/api': 'http://localhost:4000', '/previews': 'http://localhost:4000' } },
  build: { outDir: '../server/public', emptyOutDir: true },
  test: { environment: 'jsdom' },
});
