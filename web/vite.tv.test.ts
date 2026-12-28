// What the TV's page runs on an old TV (#482). A second generation Chromecast has Chrome 90, and the build rewrites newer
// syntax for it but adds no missing method. This builds the page and reads, in the code it really carries, everything
// reached from its entry but the screensaver, which such a TV never draws.
import { build, type Plugin } from 'vite';
import { expect, it } from 'vitest';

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

it('runs on Chrome 90, all of it but the screensaver', async () => {
  const src = `${import.meta.dirname}/src/`;
  const read = new Map<string, string>();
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
        for (const [id, module] of Object.entries(chunk.modules)) {
          if (id.startsWith(src) && reached.has(id) && module.code)
            read.set(id.slice(src.length), module.code);
        }
      }
    },
  };
  await build({
    root: import.meta.dirname,
    mode: 'tv',
    logLevel: 'silent',
    plugins: [reader],
    build: { write: false, minify: false },
  });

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
