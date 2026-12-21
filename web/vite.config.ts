import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { trialTarget } from './vite.trial.ts';

// `base: './'` makes every link in the build relative, so one build works at /next/ on the Mac,
// at / on a hosted site, and anywhere else. Routes are hash routes, so no server needs route rules.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  server: {
    // `npm run dev:trial` only: send /api to a trial dashboard. Plain `npm run dev` uses sample data.
    proxy: mode === 'trial' ? { '/api': { target: trialTarget(process.env) } } : undefined,
  },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
    restoreMocks: true,
  },
}));
