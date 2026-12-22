import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Relative base: the built site works from any sub-path (GitHub Pages project sites, file previews…).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
