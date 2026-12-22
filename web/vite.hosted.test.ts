import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hostedFiles } from './vite.hosted';

const out = mkdtempSync(join(tmpdir(), 'onair-hosted-'));
const HOSTED = ['404.html', '_headers', '_routes.json'];

async function built(name: string, env: Record<string, string>): Promise<string[]> {
  const outDir = join(out, name);
  const input = 'virtual:nothing';
  await build({
    configFile: false,
    logLevel: 'silent',
    publicDir: false,
    plugins: [
      hostedFiles(env),
      {
        name: 'nothing',
        resolveId: (id) => (id === input ? id : null),
        load: (id) => (id === input ? 'export {}' : null),
      },
    ],
    build: { outDir, rolldownOptions: { input } },
  });
  return readdirSync(outDir).filter((file) => file !== 'assets');
}

let files: string[];
let headers: string;
beforeAll(async () => {
  files = await built('hosted', { VITE_ONAIR_HOSTED: '1' });
  headers = readFileSync(join(out, 'hosted', '_headers'), 'utf8');
});
afterAll(() => rmSync(out, { recursive: true }));

/** The headers under one path of the file. */
function under(path: string): Record<string, string> {
  const lines = headers.split('\n').filter((line) => line && !line.startsWith('#'));
  const block = lines.slice(lines.indexOf(path) + 1);
  const end = block.findIndex((line) => !line.startsWith(' '));
  return Object.fromEntries(
    (end < 0 ? block : block.slice(0, end)).map((line) => {
      const [name = '', ...value] = line.trim().split(': ');
      return [name, value.join(': ')];
    }),
  );
}

describe("Cloudflare's files", () => {
  it('are in a hosted build and never in the one the Mac serves', async () => {
    expect(files.sort()).toEqual(HOSTED);
    expect(await built('mac', {})).toEqual([]);
  });

  it('keep hashed files for long and the entry page not at all', () => {
    expect(under('/assets/*')['Cache-Control']).toContain('immutable');
    for (const entry of ['/', '/index.html'])
      expect(under(entry)['Cache-Control']).toBe('no-cache');
    // Two rules for one header are joined by a comma, so the rule for everything has none.
    expect(under('/*')['Cache-Control']).toBeUndefined();
  });

  it('let sound and pictures come from any https host, and scripts only from here', () => {
    const policy = under('/*')['Content-Security-Policy'] ?? '';
    const parts = Object.fromEntries(policy.split('; ').map((p) => [p.split(' ')[0], p]));
    expect(parts['script-src']).toBe("script-src 'self'");
    expect(parts['connect-src']).toBe("connect-src 'self'");
    expect(parts['media-src']).toBe('media-src https: blob:');
    expect(parts['img-src']).toContain('https:');
    expect(policy).not.toContain('unsafe');
  });

  it('send only /api to the proxy, so the page itself never counts against the daily limit', () => {
    const routes = JSON.parse(readFileSync(join(out, 'hosted', '_routes.json'), 'utf8'));
    expect(routes.include).toEqual(['/api/*']);
  });
});
