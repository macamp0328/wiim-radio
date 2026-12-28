// Opens page.html in headless Chrome at 390 and 427 px: works each idea by touch, looks for what is
// too small or cut off, checks that nothing moves under "reduce motion", and takes the pictures.
// From the repository's top:  node docs/design/drawings/275-sound-map/source/check.mjs [folder for PNGs]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startChrome } from '../../../../../web/scripts/design-check/chrome.mjs';

const here = dirname(new URL(import.meta.url).pathname);
const page = pathToFileURL(join(here, '..', 'page.html')).href;
const shots = process.argv[2] ? resolve(process.argv[2]) : null;
const img = join(here, '..', 'img');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const faults = [];
const expect = (ok, words) => { if (!ok) faults.push(words); };

const chrome = await startChrome();
const tab = await chrome.tab();

async function open(width, hash, { reduce = false } = {}) {
  const height = width >= 420 ? 855 : 780;
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
  await tab.send('Page.navigate', { url: 'about:blank' });
  await sleep(60);
  await tab.send('Page.navigate', { url: `${page}#${hash}` });
  await sleep(250);
  await tab.evaluate('document.fonts.ready.then(() => true)');
  await sleep(900);
}

const touch = (type, x, y) => tab.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function tap(x, y) { await touch('touchStart', x, y); await sleep(30); await touch('touchEnd'); await sleep(150); }
async function drag(x0, y0, x1, y1) {
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8); await sleep(16); }
  await touch('touchEnd');
  await sleep(600);
}
const box = (selector) => tab.evaluate(`(() => { const r = document.querySelector('.screen:not([hidden]) ${selector}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const card = () => tab.evaluate("document.querySelector('.screen:not([hidden]) .card').innerText.replace(/\\n/g, ' | ')");

const LOOK = `(() => {
  const screen = document.querySelector('.screen:not([hidden])');
  const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways: ' + document.documentElement.scrollWidth);
  if (screen.getBoundingClientRect().bottom > innerHeight + 1) out.push('the screen runs past the foot: ' + Math.round(screen.getBoundingClientRect().bottom) + ' of ' + innerHeight);
  if (screen.scrollHeight > screen.clientHeight + 1) out.push('something is pushed out of the screen: ' + screen.scrollHeight + ' of ' + screen.clientHeight);
  const inDial = (e) => e.closest('.dial-window');
  for (const e of document.querySelectorAll('button, select, [role=slider], .scale')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 39.5 || r.height < 39.5) {
      // The faces on the map where they are stand closer and smaller, as on the real map.
      if (e.matches('.field .face') && screen.querySelector('.switch [aria-pressed=true]').textContent === 'Where they are') continue;
      out.push('small: ' + (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30) + ' ' + Math.round(r.width) + ' by ' + Math.round(r.height));
    }
  }
  const faces = [...screen.querySelectorAll('.field .face, .house .face')].filter(seen).map((e) => { const r = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label'), x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; });
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    const d = Math.hypot(faces[i].x - faces[j].x, faces[i].y - faces[j].y);
    if (d < faces[i].w * 0.8) out.push('faces crowd: ' + faces[i].n + ' and ' + faces[j].n + ' ' + Math.round(d));
  }
  for (const e of screen.querySelectorAll('.card .who b, .card .well > *, .card .why, .head h1, .post, .end, .room .label')) {
    if (seen(e) && e.scrollWidth > e.clientWidth + 1) out.push('cut: ' + e.textContent.slice(0, 40));
  }
  return out;
})()`;

const HOURS = ['tue2', 'tue7', 'sat1', 'sat9', 'sun8a', 'sun8p'];
const VIEWS = ['a', 'b', 'c', 'c,sound', 'c,classical,sound', 'd'];

for (const width of [390, 427]) {
  // Every idea at every hour: nothing small, cut off or piled up.
  for (const view of VIEWS) for (const hour of HOURS) {
    await open(width, `${view},hour=${hour}`, { reduce: true });
    for (const f of await tab.evaluate(LOOK)) faults.push(`${width} ${view} ${hour}: ${f}`);
  }

  // By touch.
  await open(width, 'a');
  let before = await card();
  let at = await box('.dial-window');
  await drag(at.x + at.w * 0.8, at.y + at.h / 2, at.x + at.w * 0.2, at.y + at.h / 2);
  expect((await card()) !== before, `${width} a: a drag on the dial changes nothing`);
  before = await card();
  at = await box('.scale');
  await tap(at.x + at.w * 0.97, at.y + at.h / 2);
  await sleep(500);
  expect((await card()) !== before, `${width} a: a tap on the line changes nothing`);
  at = await box('.play');
  await tap(at.x + at.w / 2, at.y + at.h / 2);
  expect(await tab.evaluate("!!document.querySelector('.toast') && !!document.querySelector('.play[aria-pressed=true]')"), `${width} a: Play does not answer`);
  at = await box('.talkrow .face');
  await tap(at.x + at.w / 2, at.y + at.h / 2);
  expect((await card()).includes('WUNC'), `${width} a: the talker does not come up`);

  await open(width, 'b');
  before = await card();
  at = await box('.knob');
  await drag(at.x + at.w / 2, at.y + at.h / 2, at.x + at.w / 2 - 90, at.y + at.h / 2);
  expect((await card()) !== before, `${width} b: turning a knob changes nothing`);
  at = await box('.speaker .face.small:not([hidden])');
  before = await card();
  await tap(at.x + at.w / 2, at.y + at.h / 2);
  expect((await card()) !== before, `${width} b: a tap on a second face changes nothing`);
  at = await box('.lever button:last-child');
  await tap(at.x + at.w / 2, at.y + at.h / 2);
  expect((await card()).includes('WUNC'), `${width} b: the Talk lever does not bring talk`);

  await open(width, 'c');
  at = await box('.switch button:last-child');
  await tap(at.x + at.w / 2, at.y + at.h / 2);
  await sleep(900);
  at = await box('.field');
  await drag(at.x + at.w * 0.2, at.y + at.h * 0.3, at.x + at.w * 0.3, at.y + at.h * 0.4);
  before = await card();
  await drag(at.x + at.w * 0.3, at.y + at.h * 0.4, at.x + at.w * 0.85, at.y + at.h * 0.75);
  expect((await card()) !== before, `${width} c: dragging the dot changes nothing`);

  await open(width, 'd');
  at = await box('.room[aria-label="Cellar"]');
  await tap(at.x + at.w / 2, at.y + 14);
  before = await card();
  expect(before.includes('cellar'), `${width} d: knocking on the cellar brings nobody: ${before}`);
  await tap(at.x + at.w / 2, at.y + 14);
  expect((await card()) !== before, `${width} d: a second knock brings nobody else`);

  // Under "reduce motion" nothing is on the move after any of it.
  for (const view of VIEWS) {
    await open(width, `${view},pick=2,play=2`, { reduce: true });
    await tab.evaluate("(() => { const s = document.querySelector('select'); s.value = 3; s.dispatchEvent(new Event('change')); })()");
    await sleep(60);
    const moving = await tab.evaluate("document.getAnimations().length + [...document.querySelectorAll('*')].filter((e) => parseFloat(getComputedStyle(e).transitionDuration) > 0).length");
    expect(moving === 0, `${width} ${view}: ${moving} things can still move under reduce motion`);
  }
}
for (const e of tab.errors) faults.push(`page error: ${e}`);

// The pictures.
if (shots) {
  mkdirSync(shots, { recursive: true });
  mkdirSync(img, { recursive: true });
  const take = async (name, hash, width = 427) => {
    await open(width, hash);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    const png = join(shots, `${name}.png`);
    writeFileSync(png, Buffer.from(data, 'base64'));
    execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '640', '0', png, '-o', join(img, `${name}.webp`)]);
  };
  await take('a-dial', 'a,pick=3');
  await take('a-moved', 'a,hour=sat9,pick=9');
  await take('b-knobs', 'b');
  await take('c-cities', 'c');
  await take('c-sound', 'c,sound,pick=2');
  await take('c-moved', 'c,sound,hour=sat9,pick=9');
  await take('c-classical', 'c,classical,sound');
  await take('d-house', 'd,pick=8');
  await take('d-moved', 'd,hour=sat9,pick=9');
}
await chrome.stop();
console.log(faults.length ? faults.join('\n') : 'all well');
process.exit(faults.length ? 1 : 0);
