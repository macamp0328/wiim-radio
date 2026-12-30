// Does anything move when the hosted site opens (#93)? Miles, 22 Dec 2026: "I don't want the station
// buttons moving around with a reload and rerender".
//
//   npm run check:entry
//
// Builds the page as the hosted site has it, opens it locked in headless Chrome, types the password
// and writes down the box of every station key on every frame, from the first character until half
// a second after the lock is gone. It fails if a key moves or changes size by more than 0.01 px, if a
// key is not the very same element, or if a frame shows an awake deck without its songs. The keys of
// the bottom row are measured one by one, and must be as many asleep as awake (#186). The same for
// someone who is let in already: no lock on any frame, and every key where it stays. And both again
// for a page whose server does not answer at first (#232): the sign and the words, then the deck by
// itself, the sign where it was. A server that is only slow must show no words. About a minute.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { startChrome } from './design-check/chrome.mjs';
import { serve } from './design-check/server.mjs';

const SIZES = [
  [320, 568, 2],
  [360, 640, 3],
  [390, 844, 3],
  [427, 817, 3],
  [897, 295, 2.25],
  [1180, 820, 2],
];
const TABS = 4;

process.env.VITE_ONAIR_HOSTED = '1';
const dist = mkdtempSync(join(tmpdir(), 'onair-entry-'));
await build({
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'error',
  build: { outDir: dist, emptyOutDir: true },
});

// Runs in the page from its first moment: one line for each frame.
const RECORDER = `(() => {
  const frames = []; let first = null;
  const box = (el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
  const step = ({ data }) => {
    const keys = [...document.querySelectorAll('.stkey')];
    // Added since the frame was painted: nobody has seen these yet. They count from the next one.
    if (keys.length !== data) return;
    const shell = document.querySelector('.shell');
    if (shell) {
      if (!first && keys.length) first = keys;
      frames.push({
        t: performance.now(), lock: shell.dataset.lock ?? 'open', keys: keys.map(box),
        lost: Boolean(document.querySelector('.lock-lost')), sign: box(document.querySelector('.shell-light')),
        same: !first || (keys.length === first.length && keys.every((k, i) => k === first[i])),
        songs: keys.length > 0 && keys.every((k) => k.querySelector('.stkey-name').textContent && k.querySelector('.stkey-song').textContent),
        stirs: document.getAnimations().filter((a) => a.id === 'stir').length,
        sleep: Number(getComputedStyle(shell).getPropertyValue('--sleep')),
        parts: ['.keys-tray', '.shell-light', '.shell-cast', '.shell-more', '.shell-strip', '.shell-bottom'].map((s) => box(document.querySelector(s))),
        bottom: [...document.querySelectorAll('.bottom-keys > *')].map(box),
      });
    }
  };
  // Read once the frame is painted. In requestAnimationFrame itself the tray's scroll animation has
  // not been applied yet to keys that are new in this frame, and they would seem to move.
  const painted = new MessageChannel();
  painted.port1.onmessage = step;
  const tick = () => { painted.port2.postMessage(document.querySelectorAll('.stkey').length); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__entry = { frames, clear: () => { frames.length = 0; } };
})()`;

const jobs = [];
for (const size of SIZES)
  for (const speed of ['fast', 'slow']) {
    jobs.push({ size, speed, kind: 'enter' });
    jobs.push({ size, speed, kind: 'enter', scrolled: true });
    jobs.push({ size, speed, kind: 'inside' });
  }
for (const size of SIZES) {
  jobs.push({ size, speed: 'fast', kind: 'enter', away: true });
  jobs.push({ size, speed: 'fast', kind: 'inside', away: true });
}
for (const size of [SIZES[3], SIZES[5]]) {
  jobs.push({ size, speed: 'fast', kind: 'enter', reduce: true });
  jobs.push({ size, speed: 'fast', kind: 'enter', wrongFirst: true, go: true, rest: true });
  jobs.push({ size, speed: 'fast', kind: 'enter', fill: true });
}

const server = await serve(dist);
const chrome = await startChrome();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

// A fifth bottom key while locked and gone once it opens, which is what the public site would do if
// its lock took it for the house. The row's own box never changes, so only the keys can tell.
const FIVE_THEN_FOUR = `(() => {
  const row = document.querySelector('.bottom-keys'), fifth = row.lastElementChild.cloneNode(true);
  row.append(fifth);
  const shell = document.querySelector('.shell');
  new MutationObserver((_, watch) => {
    if (shell.dataset.lock === 'locked') return;
    fifth.remove();
    watch.disconnect();
  }).observe(shell, { attributes: true, attributeFilter: ['data-lock'] });
})()`;

// The check checks itself: each of these is put into the page and has to be found.
const BREAKS = [
  ['a key moved', `.shell[data-lock="waking"] .keys-grid { padding-top: 1px !important }`],
  ['a part of the deck moved', `.shell[data-lock="waking"] .shell-strip { translate: 0 1px }`],
  ['a key moved', `.shell[data-lock="locked"] .stkey { translate: 0 calc(var(--stir) * 1px) }`],
  ['not the same elements', null],
  ['the bottom keys were not as many', null, FIVE_THEN_FOUR],
];
for (const [finds, css, script] of BREAKS)
  jobs.unshift({ size: SIZES[1], speed: 'fast', kind: 'enter', finds, css, script });

async function until(tab, what, expression) {
  for (let i = 0; i < 400; i++) {
    if (await tab.evaluate(expression).catch(() => false)) return;
    await wait(25);
  }
  throw new Error(`waited in vain for: ${what}`);
}

const LOCKED = `document.querySelector('.shell')?.dataset.lock === 'locked' && document.querySelectorAll('.stkey').length > 0`;
const OPEN = `document.querySelector('.shell') && !document.querySelector('.shell').dataset.lock && document.querySelectorAll('.stkey').length > 0`;

async function type(tab, password, { go, fill, rest }) {
  await tab.evaluate(`document.getElementById('lock-password').select()`);
  // Two characters too many, taken away again. `fill`: all at once, as a password manager does.
  if (fill) await tab.send('Input.insertText', { text: password });
  else {
    for (const text of `${password}zz`) {
      await tab.send('Input.insertText', { text });
      await wait(110);
    }
    for (let i = 0; i < 2; i++) {
      for (const kind of ['rawKeyDown', 'keyUp'])
        await tab.send('Input.dispatchKeyEvent', {
          type: kind,
          key: 'Backspace',
          code: 'Backspace',
          windowsVirtualKeyCode: 8,
        });
      await wait(60);
    }
  }
  if (rest) {
    await wait(1700);
    const still = await tab.evaluate(
      `document.getAnimations().filter((a) => a.id === 'stir' || a.transitionProperty === '--warm').length`,
    );
    if (still) throw new Error('something still stirs after the typing has stopped');
  }
  if (go) {
    for (const kind of ['rawKeyDown', 'char', 'keyUp'])
      await tab.send('Input.dispatchKeyEvent', {
        type: kind,
        key: 'Enter',
        code: 'Enter',
        windowsVirtualKeyCode: 13,
        ...(kind === 'char' ? { text: '\r' } : {}),
      });
    return;
  }
  const [x, y] = await tab.evaluate(
    `(() => { const r = document.querySelector('.lock-go').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
  );
  for (const kind of ['mousePressed', 'mouseReleased'])
    await tab.send('Input.dispatchMouseEvent', { type: kind, x, y, button: 'left', clickCount: 1 });
}

async function run(tab, job, n) {
  const [width, height, deviceScaleFactor] = job.size;
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor,
    mobile: width < 1000,
  });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: width < 1000 });
  await tab.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: job.reduce ? 'reduce' : 'no-preference' }],
  });
  const set = job.kind === 'inside' ? 'hosted' : 'locked';
  const name = `${job.away ? 'away' : job.speed === 'slow' ? 'slow' : 'quick'}${n}--${set}`;
  await tab.send('Page.navigate', { url: server.url(name, '#/') });
  if (job.away) {
    await until(tab, 'the words', `Boolean(document.querySelector('.lock-lost'))`);
    await wait(300);
    server.release(name);
  }
  if (job.kind === 'enter') {
    await until(tab, 'the lock', LOCKED);
    await wait(200);
    if (job.scrolled) {
      const at = await tab.evaluate(
        `(() => { const g = document.querySelector('.keys-grid'); g.scrollTop = 90; return g.scrollTop; })()`,
      );
      job.at = at;
      await wait(100);
    }
    if (job.script) await tab.evaluate(job.script);
    else if (job.css)
      await tab.evaluate(
        `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(job.css)} }))`,
      );
    else if (job.finds)
      await tab.evaluate(
        `setTimeout(() => { const k = document.querySelector('.stkey'); k.replaceWith(k.cloneNode(true)); }, 200)`,
      );
    // What was seen while the server was away is kept: the sign is held against it below.
    if (!job.away) await tab.evaluate('window.__entry.clear()');
    await wait(60);
    if (job.wrongFirst) {
      await type(tab, 'wrong', job);
      await until(tab, 'Wrong password', `document.querySelector('.lock-says').textContent !== ''`);
    }
    await type(tab, 'sesame', job);
  }
  await until(tab, 'the deck', OPEN);
  await wait(500);
  const frames = await tab.evaluate('window.__entry.frames');
  const seen = frames.filter((f) => f.keys.length);
  const first = seen[0];
  const moved = (part) =>
    Math.max(
      ...seen.map((f) =>
        Math.max(
          ...f[part].flatMap((b, i) => b.map((v, k) => Math.abs(v - (first[part][i]?.[k] ?? 1e9)))),
        ),
      ),
    );
  const wrong = [];
  const by = moved('keys');
  if (by > 0.01) wrong.push(`a key moved or changed by ${by.toFixed(2)} px`);
  const parts = moved('parts');
  if (parts > 0.01) wrong.push(`a part of the deck moved or changed by ${parts.toFixed(2)} px`);
  const row = first?.bottom.length ?? 0;
  if (!row || seen.some((f) => f.bottom.length !== row))
    wrong.push('the bottom keys were not as many on every frame');
  const low = moved('bottom');
  if (low > 0.01) wrong.push(`a bottom key moved or changed by ${low.toFixed(2)} px`);
  if (seen.some((f) => !f.same)) wrong.push('the keys are not the same elements');
  if (seen.some((f) => f.lock !== 'locked' && !f.songs)) wrong.push('awake before the songs');
  if (job.away) {
    const sign = frames[0].sign;
    if (!frames.some((f) => f.lost && !f.keys.length)) wrong.push('it did not say it was away');
    if (frames.some((f) => f.lost && f.keys.length)) wrong.push('the words stayed over the keys');
    if (frames.some((f) => f.sign.some((v, i) => Math.abs(v - sign[i]) > 0.01)))
      wrong.push('the sign moved when the server came back');
  } else if (frames.some((f) => f.lost)) wrong.push('it said the server was away');
  if (job.kind === 'inside') {
    if (frames.some((f) => f.lock === 'locked' || f.lock === 'waking'))
      wrong.push('the lock showed');
    if (frames.some((f) => f.lock === 'open' && !f.keys.length)) wrong.push('an empty deck showed');
  } else if (job.reduce) {
    if (seen.some((f) => f.stirs)) wrong.push('it stirred with reduced motion');
  } else {
    const between = seen.filter((f) => f.sleep > 0.02 && f.sleep < 0.98).length;
    if (!seen.some((f) => f.stirs)) wrong.push('typing did not stir the deck');
    if (between < 5) wrong.push(`it did not wake by degrees (${between} frames)`);
  }
  if (job.finds) {
    if (!wrong.some((w) => w.includes(job.finds))) {
      failed++;
      console.log(`FAIL the check is broken: it does not find "${job.finds}"`);
    }
    return;
  }
  const what = [
    `${width}x${height}`,
    job.speed,
    job.kind === 'inside' ? 'already in' : 'password',
    job.scrolled ? `scrolled ${job.at}` : '',
    job.fill ? 'filled in at once' : '',
    job.reduce ? 'reduced motion' : '',
    job.away ? 'server away at first' : '',
    job.wrongFirst ? 'wrong first, Enter key' : '',
  ].filter(Boolean);
  if (wrong.length) failed++;
  console.log(
    `${wrong.length ? 'FAIL' : ' ok '} ${what.join(', ')}: ${seen.length} frames, ${first?.keys.length} keys and ${row} below, moved ${by.toFixed(3)} px${wrong.length ? `. ${wrong.join('; ')}` : ''}`,
  );
}

try {
  let next = 0;
  await Promise.all(
    Array.from({ length: TABS }, async () => {
      const tab = await chrome.tab();
      await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
      while (next < jobs.length) {
        const n = next++;
        await run(tab, jobs[n], n);
        for (const e of tab.errors.splice(0)) {
          failed++;
          console.log(`FAIL page error: ${e}`);
        }
      }
    }),
  );
} finally {
  await chrome.stop();
  server.stop();
  rmSync(dist, { recursive: true, force: true });
}
console.log(
  failed
    ? `${failed} failed`
    : `Nothing moved in ${jobs.length - BREAKS.length} runs, and ${BREAKS.length} planted faults were found.`,
);
process.exit(failed ? 1 : 0);
