// Headless Chrome as a phone, for check.mjs: opens page.html, touches it, takes its picture.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { joinChrome, startChrome, tempProfile } from '../../../../../web/scripts/design-check/chrome.mjs';

const page = pathToFileURL(join(dirname(new URL(import.meta.url).pathname), '..', 'page.html')).href;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chrome that draws with the graphics chip, as a phone does. */
export async function withChip() {
  const profile = tempProfile('onair-chip-');
  const exe = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const flags = ['--headless=new', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
  spawn(exe, [...flags, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', `--user-data-dir=${profile.path}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  const file = join(profile.path, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100);
  await sleep(200);
  const joined = await joinChrome(readFileSync(file, 'utf8').split('\n')[0]);
  return { tab: joined.tab, stop: async () => { await joined.stop(); await profile.remove(); } };
}

export async function phone({ hash = '', width = 427, height = width >= 420 ? 855 : 780, dpr = 2, reduce = false, slow = 1, chip = false } = {}) {
  const chrome = chip ? await withChip() : await startChrome();
  const tab = await chrome.tab();
  const asked = [];
  await tab.send('Network.enable');
  tab.listen((method, p) => {
    if (method === 'Network.requestWillBeSent' && !/^(data|file|about|blob):/.test(p.request.url)) asked.push(p.request.url);
    if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(p.type)) tab.errors.push(p.args[0]?.value);
  });
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: true });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
  if (slow > 1) await tab.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await tab.send('Page.navigate', { url: page + hash });
  for (let i = 0; i < 100 && !(await tab.evaluate('window.ready === true').catch(() => false)); i++) await sleep(50);
  await sleep(150);
  const top = await tab.evaluate("document.getElementById('stage').getBoundingClientRect().top");
  const touch = (type, x, y) => tab.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + top }] });
  const me = {
    errors: tab.errors, asked, stop: () => chrome.stop(),
    run: (code) => tab.evaluate(code),
    down: (x, y) => touch('touchStart', x, y),
    move: (x, y) => touch('touchMove', x, y),
    up: () => touch('touchEnd'),
    async slide(x0, y0, x1, y1, ms = 200) {
      const n = Math.max(2, Math.round(ms / 16));
      for (let i = 1; i <= n; i++) { await me.move(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); await sleep(12); }
    },
    way: (w) => tab.evaluate(`document.querySelector('[data-way=${w}]').click()`),
    /** Where the page is now: the car in miles from New York and from Chapel Hill, how close up, what the key says. */
    where: () => tab.evaluate(`({ york: Math.round(Math.hypot(car.x - NEW_YORK[0], car.y - NEW_YORK[1]) / MILE), home: Math.round(Math.hypot(car.x - HOME[0], car.y - HOME[1]) / MILE), depth: +depth.toFixed(2), key: el('tune-name').textContent, also: el('tune-where').textContent, others: [...document.querySelectorAll('#others .t')].map((e) => e.textContent).join(' ') })`),
    /** Where a place is on the screen, in the stage's own pixels. */
    spot: (code) => tab.evaluate(`(() => { const o = ${code}, c = camera(); return { x: (o.x - c.x) * c.z + mid().x, y: (o.y - c.y) * c.z + mid().y }; })()`),
    async shot(file) { writeFileSync(file, Buffer.from((await tab.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
  };
  return me;
}
