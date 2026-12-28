import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { hostedFiles } from './vite.hosted.ts';
import { TV_NOTICES, thirdPartyNotices } from './vite.notices.ts';
import { trialTarget } from './vite.trial.ts';

// The page never loads the sample data (#137): only the bench does, from its own chunk. That is easy to
// undo without noticing (one static use of a fixture from anything the page draws), so the build stops
// if any of it is in the main script or in a script the main one loads with it.
function noSampleData(): Plugin {
  return {
    name: 'no-sample-data',
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      const loaded = new Set(chunks.filter((c) => c.isEntry).map((c) => c.fileName));
      // A Set visits what is added while it is walked, so this reaches imports of imports.
      for (const name of loaded) {
        const chunk = chunks.find((c) => c.fileName === name);
        for (const next of chunk?.imports ?? []) loaded.add(next);
        for (const [id, module] of Object.entries(chunk?.modules ?? {})) {
          if (module.renderedLength && /\/src\/api\/(fixtures\/|sample\.ts)/.test(id)) {
            this.error(`The page would load sample data: ${id}`);
          }
        }
      }
    },
  };
}

// `base: './'` makes every link in the build relative, so one build works at /next/ on the Mac,
// at / on a hosted site, and anywhere else. Routes are hash routes, so no server needs route rules.
//
// `--mode tv` builds the page a TV opens when somebody casts to it (#334), beside the public site's
// page and after it (`npm run build:hosted`). A build of its own, because two pages in one would share
// their scripts and styles, and so change what everybody else loads and the order of its styles.
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'tv' ? false : 'public',
  plugins: [
    react(),
    noSampleData(),
    ...(mode === 'tv' ? [thirdPartyNotices(TV_NOTICES)] : [thirdPartyNotices(), hostedFiles()]),
  ],
  server: {
    // `npm run dev:trial` only: send /api to a trial dashboard. Plain `npm run dev` uses sample data.
    proxy: mode === 'trial' ? { '/api': { target: trialTarget(process.env) } } : undefined,
  },
  build: {
    // A TV's browser may be years old: a second generation Chromecast has Chrome 90 (#482). Script and
    // style sheet are put out in words it knows. Only its own page: everybody else's stays as it is.
    ...(mode === 'tv' ? { target: 'chrome90' } : {}),
    outDir: 'dist',
    emptyOutDir: mode !== 'tv',
    sourcemap: false,
    // Nothing in src/api does anything just by being imported. Saying so lets the bundler put the
    // sample modules in the chunk that uses them, although `src/api/index.ts` passes them all on.
    rolldownOptions: {
      // Chrome 90 has class fields but not all that came with them, so for the TV the build rewrites
      // them. Set plainly, they need no helper of somebody else's, which the notices would have to name.
      ...(mode === 'tv'
        ? {
            input: `${import.meta.dirname}/tv.html`,
            transform: { assumptions: { setPublicClassFields: true } },
          }
        : {}),
      treeshake: { moduleSideEffects: [{ test: /[\\/]src[\\/]api[\\/]/, sideEffects: false }] },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
    restoreMocks: true,
    // The map's tests are seconds of arithmetic. With other sessions at work on the same Mac the usual 5 seconds ran
    // out on tests that were right. It costs nothing when they pass.
    testTimeout: 30_000,
  },
}));
