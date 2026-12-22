// Draws the pictures that have to be PNG files (home screen, link card, Mac menu bar) from their
// sources in web/icons/, with headless Chrome. Run it after changing a source, and commit both:
//
//   npm run icons
//
// Needs Google Chrome (or CHROME=/path/to/chrome), like check:overflow. Nothing in `npm run check`
// or the release runs it: the files it writes are committed.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// source, width, height, file. The menu bar's four are for the Mac, so they live with its files.
const PICTURES = [
  ['app.svg', 180, 180, 'public/apple-touch-icon.png'],
  ['app.svg', 192, 192, 'public/icon-192.png'],
  ['app.svg', 512, 512, 'public/icon-512.png'],
  ['app-maskable.svg', 512, 512, 'public/icon-maskable-512.png'],
  ['tab.svg', 32, 32, 'public/favicon-32.png'],
  ['link-card.html', 1200, 630, 'public/link-card.png'],
  ...['ok', 'look', 'down', 'busy'].map((state) => [
    `menubar-${state}.svg`,
    72,
    72,
    `../house/static/menubar/${state}.png`,
  ]),
];

const profile = mkdtempSync(join(tmpdir(), 'onair-icons-'));
const proc = spawn(
  chrome,
  ['--headless=new', '--disable-gpu', `--user-data-dir=${profile}`, '--remote-debugging-port=0'],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);

const endpoint = new Promise((resolve, reject) => {
  let text = '';
  const timer = setTimeout(() => reject(new Error('Chrome did not start')), 15000);
  proc.stderr.on('data', (chunk) => {
    text += chunk;
    const found = text.match(/DevTools listening on ws:\/\/([\d.]+:\d+)/);
    if (!found) return;
    clearTimeout(timer);
    resolve(found[1]);
  });
  proc.on('error', reject);
});

try {
  const host = await endpoint;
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
  let loaded = () => {};
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Page.loadEventFired') loaded();
    if (!pending.has(msg.id)) return;
    if (msg.error) pending.get(msg.id).reject(new Error(msg.error.message));
    else pending.get(msg.id).resolve(msg.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });

  await send('Page.enable');
  // No page colour behind the picture, so the menu bar and tab icons stay see-through.
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const [source, width, height, file] of PICTURES) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const done = new Promise((resolve) => {
      loaded = resolve;
    });
    await send('Page.navigate', { url: new URL(`../icons/${source}`, import.meta.url).href });
    await done;
    await send('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(at(file), Buffer.from(data, 'base64'));
    console.log(`${file} ${width}x${height}`);
  }
  ws.close();
  copyFileSync(at('icons/tab.svg'), at('public/favicon.svg'));
  console.log('public/favicon.svg');
} finally {
  proc.kill();
  await new Promise((resolve) => (proc.exitCode === null ? proc.once('exit', resolve) : resolve()));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
