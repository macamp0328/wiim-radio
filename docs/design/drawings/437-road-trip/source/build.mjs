// Makes ../page.html: one file with its fonts, faces, roads and script inside.
// Run from the repository's top, after `npm ci` in web/:
//   node docs/design/drawings/437-road-trip/source/build.mjs [packed.json]
// Without packed.json (pack.py makes it) the roads are taken from the page that is there already.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const here = dirname(new URL(import.meta.url).pathname);
const top = resolve(here, '../../../../..');
const web = join(top, 'web');
const to = join(here, '..', 'page.html');
const { rolldown } = await import(pathToFileURL(join(web, 'node_modules/rolldown/dist/index.mjs')));

const packed = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8')
  : readFileSync(to, 'utf8').match(/^const PACK = (.*);$/m)[1];

const stations = JSON.parse(
  execFileSync(
    'python3',
    ['-c', 'import json; from onair.stations import STATIONS; print(json.dumps([dict(slot=s.slot, name=s.name, city=s.city, look=s.look()) for s in STATIONS]))'],
    { cwd: top, encoding: 'utf8' },
  ),
);

const out = mkdtempSync(join(tmpdir(), 'road-trip-'));
const bundle = await rolldown({
  input: join(here, 'faces.tsx'),
  platform: 'node',
  resolve: { modules: [join(web, 'node_modules'), 'node_modules'] },
  transform: { jsx: 'react-jsx' },
  plugins: [
    { name: 'no-css', load: (id) => (id.endsWith('.css') ? { code: '', moduleType: 'js' } : null) },
    // The faces ask the page's data layer and the hat for one thing each. No station wears a hat here.
    {
      name: 'no-hats',
      resolveId: (id) => (id === '../../../api' || id === '../../map/SantaHat' ? '\0no-hats' : null),
      load: (id) => (id === '\0no-hats' ? 'export const wearsTree = () => false; export const hatLook = () => null; export const SantaHat = () => null;' : null),
    },
  ],
});
await bundle.write({ file: join(out, 'faces.mjs'), format: 'esm', codeSplitting: false });
const { face, project, KM, airOf } = await import(pathToFileURL(join(out, 'faces.mjs')));
rmSync(out, { recursive: true, force: true });

const km = (lat, lon) => { const p = project(lat, lon); return [Math.round((p.x / KM) * 10) / 10, Math.round((p.y / KM) * 10) / 10]; };
// The Drop has no figure in air.ts: docs/road-trip-research.md has 7 miles for the hill it is sent from.
// Each face is drawn apart, so all their paints have one name: give every station its own.
const own = (svg, slot) => { const id = svg.match(/linearGradient id="([^"]+)"/)?.[1]; return id ? svg.replaceAll(id, `paint-${slot}`) : svg; };
const data = stations.map((s) => {
  const svg = (singing) => face({ slot: s.slot, name: s.name, look: s.look, badges: [] }, singing);
  return {
    slot: s.slot, name: s.name, city: s.city, hue: s.look.hue, at: km(s.look.lat, s.look.lon),
    reach: airOf(s.name).km ?? 11, rest: own(svg(false), s.slot), sing: own(svg(true), s.slot),
  };
});

const font = (family, file) =>
  `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${readFileSync(join(web, 'src/theme/fonts', file)).toString('base64')}) format("woff2")}`;
const read = (name) => readFileSync(join(here, name), 'utf8');
const faceCss = readFileSync(join(web, 'src/features/screensaver/faces/faces.css'), 'utf8');
const css = [font('Bagel Fat One', 'bagel-fat-one-latin-400-normal.woff2'), font('VT323', 'vt323-latin-400-normal.woff2'), faceCss, read('page.css')].join('\n');
const script = [
  `const PACK = ${packed};`,
  `const STATIONS = ${JSON.stringify(data)};`,
  `const FACE_CSS = ${JSON.stringify(faceCss)};`,
  `const HOME = ${JSON.stringify(km(35.91, -79.06))};`,
  `const NEW_YORK = ${JSON.stringify(km(40.713, -74.006))};`,
  read('land.js'), read('roads.js'), read('app.js'),
].join('\n');

writeFileSync(
  to,
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>On Air: road trip (rough version)</title>
<style>
${css}
</style>
</head>
<body>
${read('body.html')}
<script>
${script.replaceAll('</script', '<\\/script')}
</script>
</body>
</html>
`,
);
console.log(`wrote page.html, ${Math.round(readFileSync(to).length / 1000)} kB`);
