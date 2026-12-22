import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const FOLDER = `${import.meta.dirname}/hosted`;

/**
 * Puts the files that only Cloudflare Pages reads (`web/hosted/`: headers, routes, the page for a wrong
 * address) in a build made with VITE_ONAIR_HOSTED=1. The Mac's build has none of them.
 */
export function hostedFiles(env: Record<string, string | undefined> = process.env): Plugin {
  return {
    name: 'hosted-files',
    apply: 'build',
    generateBundle() {
      if (env.VITE_ONAIR_HOSTED !== '1') return;
      for (const fileName of readdirSync(FOLDER)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(`${FOLDER}/${fileName}`) });
      }
    },
  };
}
