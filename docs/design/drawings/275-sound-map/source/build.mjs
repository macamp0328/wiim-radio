// Makes ../page.html: one file with its fonts, faces, map and script inside.
// Run from the repository's top, after `npm ci` in web/:  node docs/design/drawings/275-sound-map/source/build.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOURS, PLACES } from './places.mjs';

const here = dirname(new URL(import.meta.url).pathname);
const top = resolve(here, '../../../../..');
const web = join(top, 'web');
const { rolldown } = await import(pathToFileURL(join(web, 'node_modules/rolldown/dist/index.mjs')));

const stations = JSON.parse(
  execFileSync(
    'python3',
    ['-c', 'import json; from onair.stations import STATIONS; print(json.dumps([dict(slot=s.slot, name=s.name, city=s.city, look=s.look()) for s in STATIONS]))'],
    { cwd: top, encoding: 'utf8' },
  ),
);
const missing = stations.filter((s) => !PLACES[s.name]).map((s) => s.name);
if (missing.length) throw new Error(`places.mjs has no place for: ${missing.join(', ')}`);

const out = mkdtempSync(join(tmpdir(), 'sound-map-'));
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
const { face, country, project } = await import(pathToFileURL(join(out, 'faces.mjs')));
rmSync(out, { recursive: true, force: true });

// Every face of a station shares one gradient, kept once at the top of the page.
const gradients = [];
const data = stations.map((s) => {
  const look = { ...s.look };
  const draw = (singing) => {
    const svg = face({ slot: s.slot, name: s.name, look, badges: [] }, singing);
    const defs = svg.match(/<defs><linearGradient id="([^"]+)"[\s\S]*?<\/defs>/);
    if (!defs) return svg;
    if (!singing) gradients.push(defs[0].slice(6, -7).replace(defs[1], `paint-${s.slot}`));
    return svg.replace(defs[0], '').replaceAll(`url(#${defs[1]})`, `url(#paint-${s.slot})`);
  };
  return {
    slot: s.slot, name: s.name, city: s.city, hue: look.hue, light: look.lightness,
    at: project(look.lat, look.lon), rest: draw(false), sing: draw(true), ...PLACES[s.name],
  };
});

const read = (path) => readFileSync(join(top, path), 'utf8');
const font = (family, file, weight = 400) =>
  `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(join(web, 'src/theme/fonts', file)).toString('base64')}) format("woff2")}`;
const css = [
  font('Bagel Fat One', 'bagel-fat-one-latin-400-normal.woff2'),
  font('VT323', 'vt323-latin-400-normal.woff2'),
  font('Caveat', 'caveat-latin-700-normal.woff2', 700),
  read('web/src/features/screensaver/faces/faces.css'),
  readFileSync(join(here, 'page.css'), 'utf8'),
].join('\n');
const script = [
  `const STATIONS = ${JSON.stringify(data)};`,
  `const HOURS = ${JSON.stringify(HOURS)};`,
  `const COUNTRY = ${JSON.stringify(country)};`,
  readFileSync(join(here, 'app.js'), 'utf8'),
].join('\n');

writeFileSync(
  join(here, '..', 'page.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>On Air: what the stations sound like (drawing)</title>
<style>
${css}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${gradients.join('')}</defs></svg>
<div id="app"></div>
<script>
${script.replaceAll('</script', '<\\/script')}
</script>
</body>
</html>
`,
);
console.log('wrote page.html');
