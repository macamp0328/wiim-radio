// Does the road trip ride well? Builds the page, puts a finger on it in headless Chrome, and rides from
// Chapel Hill to New York, and with one tap to Seattle; then says how many frames a second it draws on a processor slowed 4 times.
//
//   npm run check:road                about 50 seconds; exits 1 on a fault
//   npm run check:road -- --shots     also pictures of each stop, in .shots/road/
//
// The frames are drawn with this computer's graphics chip, which is faster than a phone's: they say whether
// the page's own work fits in a frame, not how a phone feels. Needs what check:design needs.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALBERS } from '../src/features/map/country.ts';
import { joinChrome, tempProfile } from './design-check/chrome.mjs';
import { startLive, wait } from './design-check/live.mjs';

const web = fileURLToPath(new URL('..', import.meta.url));
const shots = process.argv.includes('--shots') && join(web, '.shots/road');
if (shots) mkdirSync(shots, { recursive: true });
const PIXEL = { w: 427, h: 817, dpr: 3 };

/** A place in kilometres, as places.ts has it. */
const spot = (lat, lon) => {
  const rad = Math.PI / 180;
  const r = Math.sqrt(ALBERS.c - 2 * ALBERS.n * Math.sin(lat * rad)) / ALBERS.n;
  const turn = ALBERS.n * (lon + 96) * rad;
  return {
    x: (r * Math.sin(turn) - ALBERS.x0) * 6371,
    y: (r * Math.cos(turn) - ALBERS.r0 - ALBERS.y0) * 6371,
  };
};
const home = spot(35.91, -79.06);
/** Where the bike stands at first, beside the mast. */
const CHAPEL_HILL = { x: home.x + 6, y: home.y + 9 };
const PHILADELPHIA = spot(39.95, -75.16);
const NEW_YORK = spot(40.71, -74.01);
const NEVADA = spot(39.5, -117);
const SEATTLE = spot(47.6, -122.3);

const faults = [];
const ok = (good, what) => {
  console.log(`${good ? '  ok ' : 'FAULT'} ${what}`);
  if (!good) faults.push(what);
};

/** Chrome with the graphics chip, as a phone draws. */
async function withChip() {
  const profile = tempProfile('onair-chip-');
  const exe = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const flags = [
    '--headless=new',
    '--use-angle=metal',
    '--enable-gpu-rasterization',
    '--ignore-gpu-blocklist',
    '--no-first-run',
    '--mute-audio',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost , EXCLUDE 127.0.0.1',
    `--user-data-dir=${profile.path}`,
    '--remote-debugging-port=0',
    'about:blank',
  ];
  spawn(exe, flags, { stdio: 'ignore' });
  const file = join(profile.path, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(file); i++) await wait(100);
  await wait(200);
  const joined = await joinChrome(readFileSync(file, 'utf8').split('\n')[0]);
  return {
    tab: joined.tab,
    async stop() {
      await joined.stop();
      await profile.remove();
    },
  };
}

/** Counts the pictures drawn, the frames that came late, and what held the page up. */
const WATCH = `(() => {
  const w = (window.__road = { drawn: 0, gaps: null, long: [], asked: [] });
  const fill = CanvasRenderingContext2D.prototype.setTransform;
  CanvasRenderingContext2D.prototype.setTransform = function (...a) { w.drawn++; return fill.apply(this, a); };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
  let was = 0;
  const tick = (t) => { if (w.gaps) w.gaps.push(t - was); was = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;

async function open(chrome, live, size, { set = 'hosted', calm = false, slow = 1 } = {}) {
  const tab = await chrome.tab();
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width: size.w,
    height: size.h,
    deviceScaleFactor: size.dpr,
    mobile: true,
  });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await tab.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }],
  });
  if (slow > 1) await tab.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  await tab.send('Page.navigate', {
    url: live.server.url(`road${size.w}${calm}--${set}`, '#/road'),
  });
  const here = `document.querySelector('.road-stage')?.dataset.roads === 'here' && document.fonts.status === 'loaded'`;
  for (let i = 0; i < 300 && !(await tab.evaluate(here).catch(() => false)); i++) await wait(50);
  await wait(500);
  const box = await tab.evaluate(
    `(() => { const b = document.querySelector('.road-map').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`,
  );
  const touch = (type, x, y) =>
    tab.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + x, y: box.y + y }],
    });
  const far = Math.min(box.w / (4602 * 1.03), box.h / (2908 * 1.1));
  return {
    tab,
    box,
    /** Where a place is while the whole country shows. */
    at: (p) => ({ x: box.w / 2 + (p.x - 2301) * far, y: box.h / 2 + (p.y - 1454) * far }),
    down: (x, y) => touch('touchStart', x, y),
    move: (x, y) => touch('touchMove', x, y),
    up: () => touch('touchEnd'),
    says: () =>
      tab.evaluate(
        `({ name: document.querySelector('.road-name').textContent, where: document.querySelector('.road-where').textContent, on: document.querySelector('.road-tune').getAttribute('aria-pressed'), others: [...document.querySelectorAll('.road-short')].map((e) => e.textContent).join(' ') })`,
      ),
    drawn: () => tab.evaluate('window.__road.drawn'),
    async key(type, key) {
      await tab.send('Input.dispatchKeyEvent', { type, key, code: key });
    },
    async shot(name) {
      if (!shots) return;
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
    },
  };
}

/** From Chapel Hill to New York with one finger. */
async function journey(live, chrome) {
  // A house where nothing plays: its speakers answer, so that a key can be seen to tune.
  const p = await open(chrome, live, PIXEL, { set: 'stopped' });
  let says = await p.says();
  ok(says.name === 'Tune WXYC', `it opens in Chapel Hill: "${says.name}", ${says.where}`);
  await p.shot('1-open');
  let was = await p.drawn();
  await wait(1200);
  ok((await p.drawn()) === was, 'nothing is drawn while nothing moves');

  // A finger on empty land, at the other end of the country: the bike dives in where it stands.
  const thumb = p.at(NEVADA);
  await p.down(thumb.x, thumb.y);
  await wait(700);
  ok((await p.says()).name === 'Tune WXYC', 'a touch far away leaves the bike where it stands');
  was = await p.drawn();
  await wait(400);
  ok((await p.drawn()) === was, 'nor under a finger that rests');
  await p.shot('2-down');
  // Lean the way it lies, and hold it.
  const lean = (from, to) => {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const long = Math.hypot(dx, dy);
    return p.move(thumb.x + (dx / long) * 110, thumb.y + (dy / long) * 110);
  };
  const began = Date.now();
  await lean(CHAPEL_HILL, PHILADELPHIA);
  for (let i = 0; i < 160 && (await p.says()).name !== 'Tune WXPN'; i++) await wait(50);
  says = await p.says();
  ok(
    says.name === 'Tune WXPN',
    `Philadelphia comes up after ${((Date.now() - began) / 1000).toFixed(1)} s`,
  );
  await p.shot('3-philadelphia');
  await lean(PHILADELPHIA, NEW_YORK);
  for (let i = 0; i < 100 && !/^Tune (WFMU|WKCR)/.test((await p.says()).name); i++) await wait(50);
  says = await p.says();
  ok(
    /^Tune (WFMU|WKCR)/.test(says.name),
    `then New York: "${says.name}" and ${says.others || 'nobody'}`,
  );
  await p.up();
  await wait(150);
  await p.shot('4-new-york');
  ok((await p.says()).on === 'false', 'riding tuned nothing');
  // It stays a moment, then comes up by itself, and rests.
  await wait(3000);
  was = await p.drawn();
  await wait(800);
  ok((await p.drawn()) === was, 'let go, it comes up and rests');
  await p.shot('5-up');
  const { name } = await p.says();
  await p.tab.evaluate(`document.querySelector('.road-tune').click()`);
  for (let i = 0; i < 80 && (await p.says()).on !== 'true'; i++) await wait(50);
  says = await p.says();
  ok(says.on === 'true' && name === `Tune ${says.name}`, `the key tunes: ${name}`);

  // One tap on a face, across the whole country. The face stands over its city.
  const face = p.at(SEATTLE);
  const tapped = Date.now();
  await p.down(face.x, face.y - 17);
  await wait(60);
  await p.up();
  await wait(1500);
  says = await p.says();
  ok(
    says.name === 'Ride to KEXP',
    `a tap on a far face rides there: "${says.name}", ${says.where}`,
  );
  await p.shot('6-on-its-way');
  for (let i = 0; i < 300 && (await p.says()).name !== 'Tune KEXP'; i++) await wait(50);
  says = await p.says();
  const took = (Date.now() - tapped) / 1000;
  ok(
    says.name === 'Tune KEXP' && took < 9,
    `New York to Seattle by itself in ${took.toFixed(1)} s: "${says.name}"`,
  );
  await p.shot('7-seattle');
  await wait(2800);
  // Off into the empty West, where the key leads on.
  await p.down(thumb.x, thumb.y);
  await wait(600);
  await p.move(thumb.x + 110, thumb.y);
  for (let i = 0; i < 100 && !/^Ride to/.test((await p.says()).name); i++) await wait(50);
  await wait(300);
  await p.up();
  await wait(300);
  says = await p.says();
  ok(/^Ride to/.test(says.name), `where nobody is the key leads on: "${says.name}", ${says.where}`);
  await p.tab.evaluate(`document.querySelector('.road-tune').click()`);
  for (let i = 0; i < 240 && !/^Tune/.test((await p.says()).name); i++) await wait(50);
  says = await p.says();
  ok(/^Tune/.test(says.name), `and the bike rides there by itself: "${says.name}"`);

  // The keyboard: an arrow rides, Escape comes up first and only then leaves.
  await wait(2500);
  await p.key('keyDown', 'ArrowLeft');
  await wait(1200);
  await p.key('keyDown', 'Escape');
  await p.key('keyUp', 'ArrowLeft');
  await wait(100);
  ok((await p.tab.evaluate('location.hash')) === '#/road', 'Escape comes up first');
  await wait(1300);
  await p.key('keyDown', 'Escape');
  await wait(400);
  ok((await p.tab.evaluate('location.hash')) === '#/map', 'and then leaves, to the map');

  // The way in, and the back key: once more round, by the keys on the page.
  const hash = async (is) => {
    for (let i = 0; i < 60 && (await p.tab.evaluate('location.hash')) !== is; i++) await wait(50);
    return (await p.tab.evaluate('location.hash')) === is;
  };
  await wait(700);
  await p.shot('8-the-way-in');
  await p.tab.evaluate(`document.querySelector('.map-keys a[href="#/road"]').click()`);
  ok(await hash('#/road'), "the map's key opens it");
  await wait(700);
  await p.tab.evaluate(`document.querySelector('.shell a.screen-back').click()`);
  ok(await hash('#/map'), 'and its back key leads to the map');
  ok(p.tab.errors.length === 0, `no errors on the page ${p.tab.errors.join('; ')}`);
}

/** With less motion wanted: down and up at once, and no coasting. */
async function still(live, chrome) {
  const on = await open(chrome, live, { w: 390, h: 844, dpr: 2 }, { set: 'house' });
  const first = await on.says();
  ok(first.on === 'true', `with a station on, it opens there: "${first.name}", ${first.where}`);
  await on.shot('0-a-station-plays');
  const p = await open(chrome, live, { w: 390, h: 844, dpr: 2 }, { calm: true });
  const at = p.at(PHILADELPHIA);
  await p.down(at.x + 3, at.y);
  await wait(120);
  const was = await p.drawn();
  await wait(300);
  ok((await p.drawn()) === was, 'reduce motion: it is down at once, and rests');
  await p.move(at.x + 70, at.y - 70);
  await wait(500);
  await p.up();
  await wait(100);
  const { where } = await p.says();
  await wait(200);
  ok((await p.says()).where === where, 'reduce motion: the bike stops where it is let go');
}

async function pace(live) {
  const chrome = await withChip();
  try {
    const p = await open(chrome, live, PIXEL, { slow: 4 });
    const long = await p.tab.evaluate('window.__road.long');
    console.log(
      `      while it opened, the page was held up for: ${long.join(', ') || 'nothing over 50'} ms`,
    );
    const count = async (what, run) => {
      await p.tab.evaluate('void (window.__road.gaps = [])');
      await run();
      const gaps = await p.tab.evaluate('window.__road.gaps.splice(0)');
      const rate = (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0);
      const line = `${what}: ${rate.toFixed(0)} frames a second, slowest ${Math.max(...gaps).toFixed(0)} ms (${gaps.length} frames)`;
      ok(rate > 50, line);
    };
    const at = p.at({ x: PHILADELPHIA.x + 20, y: PHILADELPHIA.y + 20 });
    await count('across the country by itself, and back', async () => {
      for (const city of [SEATTLE, PHILADELPHIA]) {
        const face = p.at(city);
        await p.down(face.x, face.y - 17);
        await wait(60);
        await p.up();
        await wait(8500);
      }
    });
    await p.down(at.x, at.y);
    await wait(900);
    await count('riding round Philadelphia and New York', async () => {
      for (const way of [1, -1, 1]) {
        await p.move(at.x + 64 * way, at.y - 64 * way);
        await wait(1100);
      }
    });
    await p.up();
    await wait(2500);
    await count('down and up', async () => {
      for (let i = 0; i < 2; i++) {
        await p.down(at.x, at.y);
        await wait(500);
        await p.up();
        await wait(1900);
      }
    });
  } finally {
    await chrome.stop();
  }
}

const live = await startLive({ web, prefix: 'road', look: '() => ({})' });
const { startChrome } = await import('./design-check/chrome.mjs');
const chrome = await startChrome();
try {
  await Promise.all([journey(live, chrome), still(live, chrome)]);
  // Alone, or the others would slow it.
  await pace(live);
} finally {
  await chrome.stop();
  await live.stop();
}
console.log(faults.length ? `\n${faults.length} faults` : '\nAll well.');
process.exit(faults.length ? 1 : 0);
