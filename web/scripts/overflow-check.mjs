// Is the page ever wider than the phone? Opens every route in headless Chrome, emulating a phone
// 390 px wide, and checks that document.documentElement.scrollWidth is 390 (the page must never
// scroll sideways, whatever a slot holds).
//
//   npm run dev                      # in one terminal (sample data)
//   npm run check:overflow           # in another; or: node scripts/overflow-check.mjs <url> [width] [deck.png]
//
// The optional third argument saves a screenshot of the deck (#/) at that width, taken the same
// way. (Headless Chrome's own --screenshot --window-size cannot go under about 500 px wide and
// crops the page instead, which looks like overflow when there is none.)
//
// Needs Google Chrome (or CHROME=/path/to/chrome). No dependency: it talks to Chrome over the
// DevTools protocol with Node's own WebSocket. It is not part of `npm run check` because that
// stays free of a browser; run it before a pull request that touches the shell or a slot.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:5173/').replace(/#.*$/, '');
const width = Number(process.argv[3] ?? 390);
const shotPath = process.argv[4];
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// The routes come from the page's own source, so a new screen or bench page is checked without
// anyone remembering to add it here. (Node strips the types from routes.ts, which has no imports.)
if (!process.features.typescript) {
  console.error(
    'This script reads src/shell/routes.ts, so it needs the Node in .node-version (type stripping).',
  );
  process.exit(2);
}
const { SCREEN_NAMES } = await import('../src/shell/routes.ts');
const root = new URL('../src/', import.meta.url);
const benchIds = [
  ...readdirSync(new URL('features/', root), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(new URL(`features/${d.name}/bench.tsx`, root)))
    .map((d) => d.name),
  'theme',
];
const routes = [
  '#/',
  ...SCREEN_NAMES.map((name) => `#/${name}`),
  '#/last10/7',
  '#/bench',
  '#/bench/all',
  ...benchIds.map((name) => `#/bench/${name}`),
];

// Without this, Chrome's own "cannot be reached" page is measured, and that one is never too wide.
const there = await fetch(base).then(
  (r) => r.ok,
  () => false,
);
if (!there) {
  console.error(`Nothing answers at ${base}. Start \`npm run dev\` first, or give the address.`);
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), 'onair-overflow-'));
const proc = spawn(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);

function endpoint() {
  return new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 15000);
    proc.stderr.on('data', (chunk) => {
      text += chunk;
      const m = text.match(/DevTools listening on ws:\/\/([\d.]+:\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('error', reject);
  });
}

let failed = false;
try {
  const host = await endpoint();
  const target = await (
    await fetch(`http://${host}/json/new?about:blank`, { method: 'PUT' })
  ).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const n = ++id;
      pending.set(n, resolve);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result
      .result.value;

  // Wait for the page itself, not a guessed time: the app has drawn something (the shell or the
  // bench), the fonts are loaded and two frames have passed since the reload.
  const ready = async () => {
    const until = Date.now() + 15000;
    while (Date.now() < until) {
      const done = await evaluate(
        `!window.__stale && document.readyState === 'complete' && !!document.querySelector('.shell, .bench')`,
      );
      if (done) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await evaluate(
      `document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))`,
    );
  };

  // mobile: true is what makes Chrome widen the layout viewport to fit content, as a phone does.
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await send('Page.enable');
  for (const route of routes) {
    await send('Page.navigate', { url: `${base}${route}` });
    // The same page, reloaded, so a route that is only a hash change still gets a fresh layout.
    await ready();
    // A marker on the old document: the new one has none, so "ready" cannot be the old page.
    await evaluate('window.__stale = true; location.reload()');
    await ready();
    const scrollWidth = await evaluate('document.documentElement.scrollWidth');
    const ok = scrollWidth === width;
    if (!ok) failed = true;
    if (shotPath && route === '#/') {
      const { data } = (await send('Page.captureScreenshot', { format: 'png' })).result;
      writeFileSync(shotPath, Buffer.from(data, 'base64'));
    }
    console.log(`${ok ? 'ok  ' : 'WIDE'} ${route.padEnd(16)} scrollWidth ${scrollWidth}`);
  }
  ws.close();
} catch (error) {
  console.error(error);
  failed = true;
} finally {
  proc.kill();
  await new Promise((resolve) => (proc.exitCode === null ? proc.once('exit', resolve) : resolve()));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
