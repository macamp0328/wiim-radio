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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:5173/').replace(/#.*$/, '');
const width = Number(process.argv[3] ?? 390);
const shotPath = process.argv[4];
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const routes = [
  '#/',
  '#/more',
  '#/status',
  '#/saved',
  '#/youtube',
  '#/map',
  '#/guide',
  '#/screensaver',
  '#/last10',
  '#/last10/7',
  '#/bench',
  '#/bench/all',
  '#/bench/theme',
];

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
    (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;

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
    await new Promise((r) => setTimeout(r, 700));
    // The same page, reloaded, so a route that is only a hash change still gets a fresh layout.
    await evaluate('location.reload()');
    await new Promise((r) => setTimeout(r, 900));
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
