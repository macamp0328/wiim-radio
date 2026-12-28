// What the TV's page runs on an old TV (#482). A second generation Chromecast has Chrome 90, and the build rewrites newer
// syntax for it but adds no missing method. So the page is built, and looked at twice. Our own code on it is read for such
// methods, in everything reached from its entry but the screensaver, which such a TV never draws. And the whole of it,
// packages too, is loaded with them taken away: the screensaver's modules are still loaded there, before the choice.

// @ts-expect-error: jsdom ships no types of its own.
import { JSDOM, VirtualConsole } from 'jsdom';
import { build, type Plugin } from 'vite';
import { beforeAll, expect, it, vi } from 'vitest';

/** What Chrome 90 does not have, and which Chrome brought it. */
const NEWER: [string, RegExp][] = [
  ['.at() (92)', /\.at\(/],
  ['crypto.randomUUID (92)', /\brandomUUID\b/],
  ['Object.hasOwn (93)', /\bObject\.hasOwn\b/],
  ['reportError (95)', /(?<!typeof )\breportError\(/],
  ['findLast (97)', /\.findLast(Index)?\(/],
  ['structuredClone (98)', /\bstructuredClone\b/],
  ['throwIfAborted (100)', /\.throwIfAborted\(/],
  ['AbortSignal.timeout and .any (103, 116)', /\bAbortSignal\.(timeout|any)\b/],
  ['Response.json (105)', /\bResponse\.json\(/],
  ['toSorted and the like (110)', /\.to(Sorted|Reversed|Spliced)\(/],
  ['groupBy (117)', /\b(Object|Map)\.groupBy\b/],
  [
    'withResolvers, fromAsync, canParse (119 to 121)',
    /\.withResolvers\(|\bArray\.fromAsync\b|\bURL\.canParse\b/,
  ],
];

/** Our code on the built page that an old TV runs, file by file, and the script the page starts with. */
const read = new Map<string, string>();
let entry = '';

beforeAll(async () => {
  const src = `${import.meta.dirname}/src/`;
  const reader: Plugin = {
    name: 'read-what-an-old-tv-runs',
    generateBundle(_, bundle) {
      const reached = new Set([`${src}tv/main.tsx`]);
      // A Set visits what is added while it is walked, so this reaches imports of imports.
      for (const id of reached) {
        if (id === `${src}features/screensaver/index.tsx`) continue;
        const module = this.getModuleInfo(id);
        for (const next of [
          ...(module?.importedIds ?? []),
          ...(module?.dynamicallyImportedIds ?? []),
        ])
          reached.add(next);
      }
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        if (chunk.isEntry) entry = chunk.code;
        for (const [id, module] of Object.entries(chunk.modules)) {
          if (id.startsWith(src) && reached.has(id) && module.code)
            read.set(id.slice(src.length), module.code);
        }
      }
    },
  };
  // As it ships: the test runner's own NODE_ENV would pack React's development copy.
  vi.stubEnv('NODE_ENV', 'production');
  await build({
    root: import.meta.dirname,
    mode: 'tv',
    logLevel: 'silent',
    plugins: [reader],
    build: { write: false, minify: false },
  });
  vi.unstubAllEnvs();
  // A build is seconds of work, and a hook does not get the tests' own longer time (vite.config.ts).
}, 60_000);

it('runs on Chrome 90, all of it but the screensaver', () => {
  // It did read what matters: the sound, the store, the messages and the card.
  for (const file of [
    'tv/stream.ts',
    'tv/splice.ts',
    'tv/desk.ts',
    'api/store.ts',
    'features/screensaver/PlainCard.tsx',
  ]) {
    expect([...read.keys()]).toContain(file);
  }
  const found = [...read].flatMap(([file, code]) =>
    NEWER.filter(([, pattern]) => pattern.test(code)).map(([name]) => `${file} uses ${name}`),
  );
  expect(found).toEqual([]);
});

/** The same methods, taken away inside a window of its own: the test's runner needs them. */
const TAKE_AWAY = `
for (const [on, names] of [
  [Array.prototype, ['at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced']],
  [String.prototype, ['at']],
  [Object.getPrototypeOf(Uint8Array.prototype), ['at', 'findLast', 'findLastIndex']],
  [Object, ['hasOwn', 'groupBy']],
  [Map, ['groupBy']],
  [Array, ['fromAsync']],
  [Promise, ['withResolvers']],
  [URL, ['canParse']],
  [AbortSignal, ['timeout', 'any']],
  [window, ['structuredClone', 'reportError']],
]) for (const name of names) delete on[name];
`;

it('loads on Chrome 90, the screensaver it never draws included', () => {
  // No TV, so the entry sends it on to the front page, once the top of every module has run.
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'https://tv.example/tv',
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole(),
  });
  dom.window.eval(TAKE_AWAY);
  // The page loads it as a module, which a bare window cannot: its one word only a module has is stood in for.
  const script = entry.replaceAll('import.meta', '({ url: location.href })');
  expect(script).not.toBe('');
  expect(() => dom.window.eval(script)).not.toThrow();
  dom.window.close();
});
