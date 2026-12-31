// The real page in one HTML file that asks for nothing, open at the road trip: for Miles to ride on his
// phone before it goes live. Its songs are samples and it makes no sound; everything else is the page's own.
//   cd web && node ../docs/design/drawings/437-road-trip/source/one-file.mjs <out.html>
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../../../../../web/', import.meta.url));
const { build } = await import(join(web, 'node_modules/vite/dist/node/index.js'));
const react = (await import(join(web, 'node_modules/@vitejs/plugin-react/dist/index.js'))).default;
const [out] = process.argv.slice(2);
if (!out) throw new Error('Where to? one-file.mjs <out.html>');

const dir = mkdtempSync(join(tmpdir(), 'onair-one-'));
await build({
  root: web,
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: {
    outDir: dir,
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rolldownOptions: {
      input: fileURLToPath(new URL('./try.tsx', import.meta.url)),
      output: { codeSplitting: false },
      treeshake: { moduleSideEffects: [{ test: /[\\/]src[\\/]api[\\/]/, sideEffects: false }] },
    },
  },
});
const files = readdirSync(dir, { recursive: true }).map(String);
const read = (end) => files.filter((f) => f.endsWith(end)).map((f) => readFileSync(join(dir, f), 'utf8'));
const [js, css] = [read('.js'), read('.css')];
if (js.length !== 1) throw new Error(`Not one script but ${js.length}: ${files.join(' ')}`);
rmSync(dir, { recursive: true, force: true });

writeFileSync(
  out,
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Road trip, to try out</title>
<meta name="claude:search" content="A map of the lower 48 United States with its true roads and someone on a bike, to ride with a finger. Touch the country to dive in, lean to ride, let go to come back up. Radio stations rise as cartoon faces when the bike nears them. A silent try-out with sample songs.">
<style>
${css.join('\n').replaceAll('</style', '<\\/style')}
#try{position:fixed;z-index:9999;left:50%;top:64px;translate:-50% 0;width:min(340px,calc(100% - 32px));padding:14px 16px;border:3px solid #2a1a2e;border-radius:12px;background:#fff8e6;color:#2a1a2e;font:18px/1.25 VT323,monospace;pointer-events:none}
#try[hidden]{display:none}
</style>
</head>
<body>
<div id="root"></div>
<p id="try">To try out: the real screen, with sample songs and no sound. Touch the country, lean your finger, let go.</p>
<script>addEventListener('pointerdown',()=>{document.getElementById('try').hidden=true},{once:true,capture:true})</script>
<script type="module">${js[0].replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')}</script>
</body>
</html>
`,
);
