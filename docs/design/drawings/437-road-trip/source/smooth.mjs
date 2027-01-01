// Makes the page that only answers "is it smooth on this phone?", with the packed roads inside it.
//   node docs/design/drawings/437-road-trip/source/smooth.mjs <packed.json> <page to write>
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const here = dirname(new URL(import.meta.url).pathname);
const top = resolve(here, '../../../../..');
const read = (name) => readFileSync(join(here, name), 'utf8');
export const font = (family, file) =>
  `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${readFileSync(join(top, 'web/src/theme/fonts', file)).toString('base64')}) format("woff2")}`;
const [packed, to] = process.argv.slice(2);
// Chapel Hill (35.91 north, 79.06 west) in the packed kilometres, by the page's own projection.
const A = Object.fromEntries([...readFileSync(join(top, 'web/src/features/map/country.ts'), 'utf8').matchAll(/^ {2}(\w+): (-?[\d.]+),$/gm)].map((m) => [m[1], +m[2]]));
const rad = Math.PI / 180;
const r = Math.sqrt(A.c - 2 * A.n * Math.sin(35.91 * rad)) / A.n;
const turn = A.n * (96 - 79.06) * rad;
const home = { x: (r * Math.sin(turn) - A.x0) * 6371, y: (r * Math.cos(turn) - A.r0 - A.y0) * 6371 };
const page = read('smooth.html')
  .replace('/*FONTS*/', () => [font('Bagel Fat One', 'bagel-fat-one-latin-400-normal.woff2'), font('VT323', 'vt323-latin-400-normal.woff2')].join('\n'))
  .replace('/*LAND*/', () => `const PACK = ${readFileSync(packed, 'utf8')};\n${read('land.js')}`)
  .replace('/*HOME*/', () => JSON.stringify(home));
writeFileSync(to, page);
console.log(`${Math.round(page.length / 1000)} kB`);
