// Drives page.html by touch at 390 and 427 px, in every way, and looks for what is wrong. Eight phones at once, about 25 s.
// From the repository's top:  node docs/design/drawings/437-road-trip/source/check.mjs [folder for PNGs, to take the pictures]
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { phone, sleep } from './drive.mjs';

const shots = process.argv[2] ? resolve(process.argv[2]) : null;
const img = join(dirname(new URL(import.meta.url).pathname), '..', 'img');
const faults = [];
const told = [];

async function run(word, options, act) {
  const p = await phone(options);
  const expect = (ok, what) => { if (!ok) faults.push(`${options.width} ${word}: ${what}`); };
  const shot = async (name) => {
    if (!shots) return;
    const png = join(shots, `${name}-${options.width}.png`);
    await p.shot(png);
    execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '640', '0', png, '-o', join(img, `${name}-${options.width}.webp`)]);
  };
  const st = (short) => `stations.find((s) => s.short === '${short}')`;
  /** Leans towards a place as a person would, until close to it. Says how many seconds it took, or null. */
  const lead = async (to, most) => {
    const m = { x: 200, y: 330 };
    await p.down(m.x, m.y);
    const t = Date.now();
    while (Date.now() - t < most * 1000) {
      const a = await p.run(`(() => { const t = ${to}; const d = Math.hypot(t.x - car.x, t.y - car.y); return { ux: (t.x - car.x) / d, uy: (t.y - car.y) / d, d: d / MILE }; })()`);
      if (a.d < 6) { await p.move(m.x, m.y); return (Date.now() - t) / 1000; }
      const k = Math.min(97, 14 + a.d * 3);
      await p.move(m.x + a.ux * k, m.y + a.uy * k);
      await sleep(50);
    }
    return null;
  };
  try {
    for (const f of await p.run(`(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
      for (const b of document.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.width && (r.width < 40 || r.height < 40)) out.push('small: ' + b.textContent); }
      for (const e of document.querySelectorAll('#tabs button, #grip, #note, #on-air, #tune-name, #tune-where')) if (e.scrollWidth > e.clientWidth + 1) out.push('cut: ' + e.textContent);
      return out; })()`)) expect(false, f);
    await act({ p, expect, shot, lead, st });
    expect(await p.run('onAir === null || !!window.meantTo'), 'driving tuned a station');
    for (const e of p.errors) expect(false, `page error: ${e}`);
    expect(!p.asked.length, `asked outside: ${p.asked}`);
  } catch (e) { expect(false, e.stack); }
  await p.stop();
}

async function dive({ p, expect, shot, lead, st }) {
  let w = await p.where();
  expect(w.depth === 0 && w.key.includes('WXYC'), `does not open over the whole country at Chapel Hill: ${JSON.stringify(w)}`);
  await shot('dive-1-open');
  const c = await p.spot('car');
  await p.down(c.x, c.y);
  await sleep(650);
  expect((await p.where()).depth === 1, 'a touch does not dive in');
  await shot('dive-2-down');
  await p.up();
  const a = await lead(st('WXPN'), 14);
  w = await p.where();
  expect(a && w.key.includes('WXPN'), `Philadelphia not reached: ${JSON.stringify(w)}`);
  await sleep(500);
  await shot('dive-3-philadelphia');
  await p.up();
  const b = await lead(st('WKCR'), 8);
  w = await p.where();
  expect(b && w.york < 15 && /WKCR|WFMU/.test(w.key) && /WKCR|WFMU/.test(w.others), `New York does not offer both: ${JSON.stringify(w)}`);
  told.push(`dive: Chapel Hill to Philadelphia ${a?.toFixed(1)} s, on to New York ${b?.toFixed(1)} s`);
  await sleep(500);
  await shot('dive-4-new-york');
  await p.up();
  await sleep(2300);
  w = await p.where();
  expect(w.depth === 0, `does not come back up by itself: ${w.depth}`);
}
async function taps({ p, expect, st }) {
  // One hop to Seattle, on the face itself.
  const k = await p.spot(st('KEXP'));
  await p.down(k.x, k.y);
  await sleep(700);
  const w = await p.where();
  expect(w.key.includes('KEXP'), `a touch on Seattle is not Seattle: ${JSON.stringify(w)}`);
  await p.up();
  await sleep(1900);
  // Anywhere is somewhere: Canada and the open sea bring you to the nearest land.
  for (const [x, y] of [[200, 30], [410 * 0.9, 500], [30, 560]]) {
    await p.down(x, y);
    await sleep(500);
    expect(await p.run('onLand(car.x, car.y)'), `a touch at ${x},${y} leaves the car in the water`);
    await p.up();
    await sleep(1900);
  }
}
async function west({ p, expect, shot, lead, st }) {
  await p.run('putCar(1900, 1500)');
  const a = await lead(st('The Drop'), 1.2);
  expect(a === null, 'the West is smaller than thought');
  await shot('dive-5-empty-west');
  await p.up();
  await sleep(1900);
  const t = await p.run("(() => { const r = el('tune').getBoundingClientRect(); return { x: r.x + 60, y: r.y + 30 }; })()");
  await p.run('putCar(HOME[0], HOME[1])');
  await sleep(500);
  expect(await p.run('onAir === null'), 'driving tuned a station');
  const top = await p.run("el('stage').getBoundingClientRect().top");
  await p.down(t.x, t.y - top);
  await p.up();
  await sleep(200);
  expect(await p.run("window.meantTo = true, onAir?.short === 'WXYC'"), 'the key does not tune');
}
async function close({ p, expect, shot }) {
  await p.way('close');
  await sleep(1000);
  await shot('close');
  let pulls = 0;
  for (; pulls < 14 && (await p.where()).york > 25; pulls++) {
    const u = await p.run('(() => { const [dx, dy] = [NEW_YORK[0] - car.x, NEW_YORK[1] - car.y]; const d = Math.hypot(dx, dy); return { ux: dx / d, uy: dy / d, k: Math.min(300, d * nearZ() * 0.6) }; })()');
    await p.down(200, 330);
    await p.slide(200, 330, 200 - u.ux * u.k, 330 - u.uy * u.k, 180);
    await p.up();
    await sleep(700);
  }
  expect(pulls < 14, `New York not reached: ${JSON.stringify(await p.where())}`);
  told.push(`close: Chapel Hill to New York in ${pulls} pulls`);
  const at = await p.run('({ x: LITTLE.x + 12, y: LITTLE.y + 22 })');
  await p.down(at.x, at.y);
  await p.up();
  await sleep(1000);
  const w = await p.where();
  expect(w.york > 1800 && w.depth === 1, `the small map does not hop west: ${JSON.stringify(w)}`);
}
async function lens({ p, expect, shot, st }) {
  await p.way('lens');
  await sleep(800);
  const c = await p.spot('car');
  await p.down(c.x, c.y);
  await sleep(250);
  const n = await p.spot(st('WXPN'));
  await p.slide(c.x, c.y, n.x, n.y, 700);
  await sleep(250);
  const w = await p.where();
  expect(w.key.includes('WXPN') && w.depth === 0, `the lens does not reach Philadelphia: ${JSON.stringify(w)}`);
  await shot('lens');
  await p.up();
  await sleep(1700);
  expect((await p.run('lens')) === 0, 'the lens stays open');
}
async function road({ p, expect, shot, lead, st }) {
  await p.way('road');
  await sleep(1000);
  await lead(st('WXPN'), 1.3);
  await shot('road');
  await p.up();
  const a = await lead(st('WXPN'), 22);
  const w = await p.where();
  expect(a !== null || w.key.includes('WXPN'), `Philadelphia not reached by road: ${JSON.stringify(w)}`);
  await p.up();
  const b = await lead(st('WFMU'), 10);
  expect(b !== null || (await p.where()).york < 20, `New York not reached by road: ${JSON.stringify(await p.where())}`);
  told.push(`road: after 1.3 s, on to Philadelphia ${a?.toFixed(1)} s, on to New York ${b?.toFixed(1)} s`);
  expect(await p.run('(() => { const n = roads().nearest(car.x, car.y); const q = roads().at(n.e, n.s); return Math.hypot(q.x - car.x, q.y - car.y) < 0.2; })()'), 'the car is off the road');
  await p.up();
}
async function reduce({ p, expect }) {
  await p.down(300, 300);
  await sleep(120);
  expect((await p.where()).depth === 1, 'reduce motion: the dive is not at once');
  await p.slide(300, 300, 360, 250, 120);
  await sleep(200);
  await p.up();
  await sleep(60);
  const a = await p.run('car.x');
  await sleep(250);
  expect(a === (await p.run('car.x')), 'reduce motion: the car coasts');
  await sleep(900);
  expect((await p.where()).depth === 0, 'reduce motion: does not come back');
}
const dial = async ({ shot }) => { await sleep(500); await shot('dial'); };

if (shots) for (const d of [shots, img]) mkdirSync(d, { recursive: true });
const jobs = [];
for (const width of [390, 427]) {
  jobs.push(['dive', { width }, dive], ['taps', { width }, taps], ['west', { width }, west], ['close', { width }, close], ['lens', { width }, lens], ['road', { width }, road], ['reduce motion', { width, reduce: true }, reduce], ['dial', { width, height: 560, hash: '#dial' }, dial]);
}
await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) await run(...jobs.shift()); }));
console.log([...told, ...(faults.length ? faults : ['all well'])].join('\n'));
process.exit(faults.length ? 1 : 0);
