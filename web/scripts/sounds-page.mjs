// The listening page for button sounds (#190) as one file that opens by itself on a phone: the
// bench page's own code and takes, with nothing to fetch except a station if one is asked for.
//
//   node scripts/sounds-page.mjs        writes docs/design/drawings/190-button-sounds/page.html
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const web = fileURLToPath(new URL('..', import.meta.url));
const out = join(web, '../docs/design/drawings/190-button-sounds');

const built = await build({
  root: web,
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  build: {
    write: false,
    lib: { entry: 'src/theme/button-sounds/page.ts', formats: ['iife'], name: 'sounds' },
  },
});
const files = [built].flat().flatMap((b) => b.output);
const script = files.find((f) => f.type === 'chunk').code;
const style = files.find((f) => f.fileName.endsWith('.css')).source;

// The theme's own values, for the few tokens the page's style names.
const tokens = readFileSync(join(web, 'src/theme/tokens.css'), 'utf8');
const root = [...new Set(style.toString().match(/--[a-z-]+/g))]
  .map((name) => `${name}:${tokens.match(new RegExp(`\\s${name}:\\s*([^;]+);`))[1]}`)
  .join(';');

mkdirSync(out, { recursive: true });
const file = join(out, 'page.html');
writeFileSync(
  file,
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>On Air: button sounds</title>
<style>:root{${root}}body{margin:0;background:var(--faceplate)}
${style}</style>
</head>
<body>
<script>
${script.replaceAll('</script', '<\\/script')}
</script>
</body>
</html>
`,
);
console.log(file);
