import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hostedFiles, siteAddress, withDate } from './vite.hosted';

const out = mkdtempSync(join(tmpdir(), 'onair-hosted-'));
const HOSTED = [
  '.well-known',
  '404.html',
  '_headers',
  '_routes.json',
  'ads.txt',
  'app-ads.txt',
  'privacy.css',
  'privacy.html',
  'robots.txt',
];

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
    // no-transform keeps Cloudflare's own script out of the page (#374), and would cost the assets their compression
    expect(under('/assets/*')['Cache-Control']).not.toContain('no-transform');
    for (const entry of ['/', '/index.html'])
      expect(under(entry)['Cache-Control']).toBe('no-cache, no-transform');
    // Two rules for one header are joined by a comma, so the rule for everything has none.
    expect(under('/*')['Cache-Control']).toBeUndefined();
  });

  it('let sound and pictures come from any https host, and scripts only from here and Google Cast', () => {
    const policy = under('/*')['Content-Security-Policy'] ?? '';
    const parts = Object.fromEntries(policy.split('; ').map((p) => [p.split(' ')[0], p]));
    expect(parts['script-src']).toBe(
      // The three folders its Cast script loads from (#334), and not the rest of that host.
      "script-src 'self' https://www.gstatic.com/cv/js/sender/v1/ https://www.gstatic.com/cast/sdk/libs/sender/1.0/ https://www.gstatic.com/eureka/clank/",
    );
    expect(parts['connect-src']).toBe("connect-src 'self'");
    expect(parts['media-src']).toBe('media-src https: blob:');
    // logos, and the song's cover in the strip, from whichever host the song's feed names
    expect(parts['img-src']).toContain('https:');
    expect(policy).not.toContain('unsafe');
  });

  it("let Google's receiver run on the TV's page, and nowhere else (#334)", () => {
    const tv = under('/tv');
    // The shared policy has to be taken off first, or both hold.
    expect(Object.keys(tv).slice(0, 2)).toEqual([
      '! Content-Security-Policy',
      'Content-Security-Policy',
    ]);
    expect(headers.indexOf('\n/tv\n')).toBeGreaterThan(headers.indexOf('\n/*\n'));
    const strict = (under('/*')['Content-Security-Policy'] ?? '').split('; ');
    const own = (tv['Content-Security-Policy'] ?? '').split('; ');
    expect(own.filter((part) => !strict.includes(part))).toEqual([
      "script-src 'self' https://www.gstatic.com/cast/sdk/libs/",
      "connect-src 'self' https: ws://localhost:*",
      "form-action 'none'",
    ]);
    expect(under('/*')['Content-Security-Policy']).not.toContain('cast/sdk/libs/ ');
    expect(tv['Cache-Control']).toBe('no-cache, no-transform');
    expect(tv['X-Robots-Tag']).toBe('noindex');
  });

  it('send only /api to the proxy, so the page itself never counts against the daily limit', () => {
    const routes = JSON.parse(readFileSync(join(out, 'hosted', '_routes.json'), 'utf8'));
    expect(routes.include).toEqual(['/api/*']);
  });
});

describe('the files that programs look for', () => {
  const read = (file: string) => readFileSync(join(out, 'hosted', file), 'utf8');

  it('refuse ad tech, data brokers and AI training by name, and welcome everyone else', () => {
    const groups = read('robots.txt')
      .replaceAll(/^#.*\n/gm, '')
      .trim()
      .split(/\n\n+/)
      .map((group) => ({
        agents: [...group.matchAll(/^User-agent: (.+)$/gm)].map((found) => found[1]),
        rules: group.split('\n').filter((line) => /^(Dis)?[Aa]llow:/.test(line)),
      }));
    const [everyone, ...refused] = groups;
    expect(everyone?.agents).toEqual(['*']);
    // The page asks /api/now for its stations, so a search engine that draws the page needs it.
    expect(everyone?.rules).toEqual(['Allow: /api/now', 'Disallow: /api/']);
    for (const group of refused) expect(group.rules).toEqual(['Allow: /ads.txt', 'Disallow: /']);
    const names = refused.flatMap((group) => group.agents);
    // These three do not heed "*", so only their names keep them out.
    expect(names).toEqual(
      expect.arrayContaining(['AdsBot-Google', 'AdsBot-Google-Mobile', 'Mediapartners-Google']),
    );
    expect(names).toEqual(expect.arrayContaining(['GPTBot', 'ClaudeBot', 'Google-Extended']));
    // Miles, 30 Dec 2026: search, and an assistant that a person sent, may come.
    for (const welcome of ['Googlebot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-User'])
      expect(names).not.toContain(welcome);
    expect(new Set(names).size).toBe(names.length);
  });

  it('say in their own formats that nothing is sold here', () => {
    for (const file of ['ads.txt', 'app-ads.txt'])
      expect(
        read(file)
          .split('\n')
          .filter((line) => line && !line.startsWith('#')),
      ).toEqual(['placeholder.example.com, placeholder, DIRECT, placeholder']);
    expect(JSON.parse(read('.well-known/gpc.json')).gpc).toBe(true);
    expect(JSON.parse(read('.well-known/tdmrep.json'))).toEqual([
      { location: '/', 'tdm-reservation': 1 },
    ]);
  });

  it('give security.txt an end within the year, which moves once a month', () => {
    const text = read('.well-known/security.txt');
    expect(text).toMatch(/^Expires: \d{4}-\d\d-01T00:00:00Z$/m);
    expect(text).toContain(`Canonical: ${siteAddress()}/.well-known/security.txt`);
    expect(text).not.toMatch(/BUILD_|SITE_|mailto:/);
    const ends = (day: string) => withDate('BUILD_PLUS_11_MONTHS', '', new Date(day));
    expect(ends('2026-12-30T12:00:00Z')).toBe('2027-11-01T00:00:00Z');
    expect(ends('2026-12-01T00:00:00Z')).toBe('2027-11-01T00:00:00Z');
    expect(ends('2027-01-31T23:59:00Z')).toBe('2027-12-01T00:00:00Z');
  });

  it('leave the privacy page with nothing from anywhere else, and no script', () => {
    const html = read('privacy.html');
    expect(html).not.toMatch(/<script|<img|<iframe|style=/);
    expect([...html.matchAll(/<link [^>]*href="([^"]+)"/g)].map((found) => found[1])).toEqual([
      '/favicon.svg',
      '/privacy.css',
    ]);
    // Cloudflare writes a script into a page that does not say this (#374).
    expect(under('/privacy')['Cache-Control']).toContain('no-transform');
  });
});

describe("the link card's address (#225)", () => {
  // The real head of the page, without its script.
  const source = readFileSync(join(import.meta.dirname, 'index.html'), 'utf8').replace(
    /<script.*<\/script>/,
    '',
  );

  async function page(name: string, env: Record<string, string>): Promise<string> {
    const root = mkdtempSync(join(out, `${name}-`));
    writeFileSync(join(root, 'index.html'), source);
    await build({
      root,
      base: './',
      configFile: false,
      logLevel: 'silent',
      publicDir: join(import.meta.dirname, 'public'),
      plugins: [hostedFiles(env)],
      build: { outDir: join(root, 'dist') },
    });
    return readFileSync(join(root, 'dist', 'index.html'), 'utf8');
  }
  const tag = (html: string, name: string) =>
    new RegExp(`property="${name}" content="([^"]*)"`).exec(html)?.[1];

  it('is full in the hosted build, and the site is named', async () => {
    const html = await page('card-hosted', { VITE_ONAIR_HOSTED: '1' });
    expect(siteAddress()).toMatch(/^https:\/\/[^/]+$/);
    expect(tag(html, 'og:image')).toBe(`${siteAddress()}/link-card.png`);
    expect(tag(html, 'og:url')).toBe(`${siteAddress()}/`);
  });

  it("is left as it was in the Mac's build", async () => {
    const html = await page('card-mac', {});
    expect(tag(html, 'og:image')).toBe('./link-card.png');
    expect(tag(html, 'og:url')).toBeUndefined();
    expect(html).not.toContain(siteAddress());
  });
});
