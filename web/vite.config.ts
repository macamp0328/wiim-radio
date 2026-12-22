import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { trialTarget } from './vite.trial.ts';

// The production build carries no sample data (#137), and that is easy to undo without noticing: one
// static use of a fixture from anything the page draws puts it back in the first load. So the build
// stops if any of it would ship.
function noSampleData(): Plugin {
  return {
    name: 'no-sample-data',
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue;
        for (const [id, module] of Object.entries(file.modules)) {
          if (module.renderedLength && /\/src\/api\/(fixtures\/|sample\.ts)/.test(id)) {
            this.error(`Sample data would ship in the production build: ${id}`);
          }
        }
      }
    },
  };
}

// `base: './'` makes every link in the build relative, so one build works at /next/ on the Mac,
// at / on a hosted site, and anywhere else. Routes are hash routes, so no server needs route rules.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), mode === 'production' && noSampleData()],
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
