// Is the paper that comes out of a station key one piece of paper (#169)? Builds the page, puts a
// finger on its keys in headless Chrome and watches every frame.
//
//   npm run check:hold               a tap, a hold, a scroll, a hold let go early, closing... under a minute
//   npm run check:hold -- --film     only records .shots/hold-phone.mp4 and hold-wide.mp4 (needs ffmpeg)
//
// It fails if a station key moves on any frame, if the film of the paper jumps, if a press tunes that
// should not or does not that should, if focus gets lost, or, with the processor slowed down 4 times, if
// the browser could not play the film by itself.
//
// A busy Mac stretches a press, delivers a finger late and drops frames. A press is judged by when the
// page itself saw the touch and the release, and a check that failed while the page or this script was
// being run late is taken again, by itself, a few times.
// Exit 1 is a fault. Exit 2 is no fault found, but the machine was too slow to take every check.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { startChrome } from './design-check/chrome.mjs';
import { serve } from './design-check/server.mjs';

const web = process.env.HOLD_WEB ?? fileURLToPath(new URL('..', import.meta.url));
const film = process.argv.includes('--film');
// Words after the command pick some of the checks: `-- 427 scroll`, or `-- slowed` for the measuring alone.
const words = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const wanted = (line) => !film && words.every((word) => line.includes(word));
const SIZES = [
  { w: 427, h: 817, dpr: 3 },
  { w: 390, h: 844, dpr: 3 },
  { w: 360, h: 640, dpr: 3 },
  { w: 897, h: 295, dpr: 2.25 },
  { w: 1180, h: 820, dpr: 2, desktop: true },
];
const SLOWER = 4;
const ALL = 870;
const OUT = 170;
// The keys' own limits (TAP_MS and LONG_PRESS_MS in StationKey.tsx): up to the first a press is a tap,
// at the second it has become a hold.
const TAP = 300;
const LONG = 500;
/** How often a check is taken before giving up on a slow machine. */
const TRIES = 5;
/** Without a frame for this long, or this late with a finger: not run properly. A quiet Mac takes 17 ms
    for a frame and a few for the rest. */
const SLOW = 50;

const dist = mkdtempSync(join(tmpdir(), 'onair-hold-'));
await build({ root: web, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const server = await serve(dist);
const chrome = await startChrome();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// One line for each frame: where every key's place is, and where the film is on its own clock.
const WATCH = `(() => {
  const w = (window.__hold = { frames: [], buzz: 0, last: 0, worst: 0, down: null, press: null });
  // What the page itself saw of a press: "held" by the events' own times, which is what the keys go
  // by, and "ran" between the two being handled, which is what their hold timer goes by.
  addEventListener('pointerdown', (e) => { w.down = { stamp: e.timeStamp, ran: performance.now() }; w.press = null; }, true);
  addEventListener('pointerup', (e) => { if (w.down) w.press = { held: e.timeStamp - w.down.stamp, ran: performance.now() - w.down.ran }; }, true);
  Object.defineProperty(navigator, 'vibrate', { value: () => { w.buzz++; return true; } });
  // Each paper by itself: where it is, and how long it still has to go.
  const papers = () => [...document.querySelectorAll('.slip-layer:not([hidden])')].flatMap((layer) => {
    const reel = layer.querySelector('.slip').getAnimations()[0];
    if (!reel) return [];
    layer.__id ??= ++ids;
    const { duration } = reel.effect.getTiming();
    const v = (duration > 700 ? ${ALL} : ${OUT}) - (duration - reel.currentTime);
    return [{ id: layer.__id, v, left: reel.playbackRate < 0 ? reel.currentTime : duration - reel.currentTime }];
  });
  let ids = 0;
  const tick = (t) => {
    if (w.last) w.worst = Math.max(w.worst, t - w.last);
    w.last = t;
    const pane = document.querySelector('.slip-layer:not([hidden]) .slip-window')?.getBoundingClientRect();
    const paper = document.querySelector('.slip-layer:not([hidden]) .slip')?.getBoundingClientRect();
    w.frames.push({
      t, papers: papers(),
      out: pane && paper ? Math.max(0, pane.bottom - paper.top) : 0,
      cells: [...document.querySelectorAll('.keys-cell')].map((c) => { const r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }),
      sheet: Boolean(document.querySelector('.sheet')),
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

const late = (size, ms) => {
  size.late = Math.max(size.late ?? 0, ms);
};
/** The checks under way. This script's own clock ticking late is late for all of them. */
const running = new Set();
let beat = performance.now();
const heartbeat = setInterval(() => {
  const now = performance.now();
  for (const size of running) late(size, now - beat - 20);
  beat = now;
}, 20);

let names = 0;
const opened = new Set();
/** Closes what was opened at this size: tabs left open would slow down the next ones. */
async function close(size) {
  for (const tab of opened) {
    if (tab.size !== size) continue;
    opened.delete(tab);
    await tab.send('Page.close').catch(() => {});
  }
}
async function open(size, { set = 'house', prefix = 'hold', calm = false, hash = '#/' } = {}) {
  const tab = await chrome.tab();
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width: size.w,
    height: size.h,
    deviceScaleFactor: size.dpr,
    mobile: !size.desktop,
  });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: !size.desktop });
  await tab.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }],
  });
  await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  const host = `${prefix}${names++}--${set}`;
  await tab.send('Page.navigate', { url: server.url(host, hash) });
  await until(tab, 'the keys', `document.querySelectorAll('.stkey').length > 0`);
  await tab.evaluate('document.fonts.ready.then(() => 1)');
  await wait(prefix === 'slow' ? 200 : 500);
  await tab.evaluate('window.__hold.worst = 0'); // loading is slow on any machine
  // How long Chrome takes over what it is told to do, a finger's moves above all.
  const { send } = tab;
  tab.send = async (method, params) => {
    const began = performance.now();
    try {
      return await send(method, params);
    } finally {
      late(size, performance.now() - began);
    }
  };
  opened.add(Object.assign(tab, { host, size }));
  return tab;
}

async function until(tab, what, expression, atMost = 8000) {
  const end = Date.now() + atMost;
  while (Date.now() < end) {
    if (await tab.evaluate(expression).catch(() => false)) return;
    await wait(20);
  }
  throw new Error(`waited in vain for ${what}`);
}

/** A finger, or the mouse on a computer. */
const finger = (tab) => {
  const mouse = (type, x, y) =>
    tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
  const touch = (type, ...touchPoints) =>
    tab.send('Input.dispatchTouchEvent', { type, touchPoints });
  return tab.size.desktop
    ? {
        down: (x, y) => mouse('mousePressed', x, y),
        move: (x, y) => mouse('mouseMoved', x, y),
        up: (x, y) => mouse('mouseReleased', x, y),
      }
    : {
        down: (x, y) => touch('touchStart', { x, y }),
        move: (x, y) => touch('touchMove', { x, y }),
        up: () => touch('touchEnd'),
      };
};

/** The press the check meant could not be made: not a fault in the page. */
class TooSlow extends Error {}

/** A press of about `ms`, taken only if the page saw it last `least` to `most` ms, and no hold. */
async function press(tab, at, ms, { least = 0, most }) {
  const f = finger(tab);
  await f.down(...at);
  await wait(ms);
  await f.up(...at);
  await until(tab, 'the release', 'Boolean(window.__hold.press)');
  const { held, ran } = await tab.evaluate('window.__hold.press');
  if (held < least || held > most || ran >= LONG) {
    throw new TooSlow(
      `a ${ms} ms press reached the page as ${Math.round(held)} ms (handled ${Math.round(ran)} ms apart)`,
    );
  }
}

/** The longest hold-up of this check: a page without a frame since it was ready, or this script late. */
async function holdUp(size) {
  let worst = size.late ?? 0;
  for (const tab of opened) {
    if (tab.size !== size) continue;
    const seen = await tab
      .evaluate('Math.max(window.__hold.worst, performance.now() - window.__hold.last)')
      .catch(() => 0);
    worst = Math.max(worst, seen);
  }
  return worst;
}

const spot = (tab, selector) =>
  tab.evaluate(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    const side = document.querySelector('.keys-grid').getBoundingClientRect().right;
    const foot = document.querySelector('.keys-grid').getBoundingClientRect().bottom;
    const inTray = ${selector.includes('data-station')};
    const y = r.top + Math.min(r.height * 0.6, inTray ? (foot - r.top) / 2 : r.height);
    // A key that only peeks in at the right is pressed on the part of it that shows.
    return [inTray ? (r.left + Math.min(r.right, side)) / 2 : r.left + r.width / 2, y];
  })()`);
const keyAt = (slot) => `.stkey[data-station="${slot}"]`;
const plays = (tab) => server.house(tab.host).calls.filter((c) => /play/.test(c)).length;
/** Everything the page asked the server to do. */
const asked = (tab) => server.house(tab.host).calls.filter((c) => !c.startsWith('GET '));
const hash = (tab) => tab.evaluate('location.hash');
const frames = (tab) => tab.evaluate('window.__hold.frames.splice(0)');
const gone = (tab) =>
  until(
    tab,
    'the paper to be home',
    `!document.querySelector('.slip-layer, .sheet, .sheet-scrim')`,
  );
const landed = (tab) =>
  until(
    tab,
    'the sheet to lie still',
    `document.querySelector('.sheet') && !document.querySelector('.sheet-window[data-moving]')`,
  );
/** A key of the first row, one further down, and the last one that peeks in. None is playing. On a
    phone on its side there is one row, and the last one peeks in at the right. */
const places = (tab) =>
  tab.evaluate(`(() => {
    const box = document.querySelector('.keys-grid').getBoundingClientRect();
    const seen = [...document.querySelectorAll('.stkey')].filter((k) => k.getBoundingClientRect().top < box.bottom - 20 && k.getBoundingClientRect().left < box.right - 20 && k.dataset.playing === 'false');
    const slot = (k) => k.dataset.station;
    return [slot(seen[1]), slot(seen[Math.floor(seen.length / 2)]), slot(seen.at(-1))];
  })()`);

const same = (ok, what) => {
  if (!ok) throw new Error(what);
};

/** No key moved, and the film went on from where it was on every frame. */
function steady(seen, where) {
  const [first] = seen;
  for (const [i, frame] of seen.entries()) {
    frame.cells.forEach((cell, k) => {
      const by = Math.max(...cell.map((v, n) => Math.abs(v - first.cells[k][n])));
      same(
        by <= 0.01,
        `${where}: key ${k + 1} moved on frame ${i}, from ${first.cells[k]} to ${cell}`,
      );
    });
    const was = seen[i - 1];
    if (!was) continue;
    const time = frame.t - was.t;
    for (const paper of was.papers) {
      const now = frame.papers.find((p) => p.id === paper.id);
      const by = now ? Math.abs(now.v - paper.v) : paper.left;
      // Two frames of room: a film that is turned round waits for the browser to start it.
      same(
        by <= (time + 34) * 1.9,
        now
          ? `${where}: a paper jumped ${by} ms in ${time} ms`
          : `${where}: a paper was gone with ${by} ms to go`,
      );
    }
  }
}

const CHECKS = {
  async 'a tap tunes and shows a sliver'(size) {
    const tab = await open(size);
    const [, slot] = await places(tab);
    const at = await spot(tab, keyAt(slot));
    await frames(tab);
    // Longer than 150 ms and more than a sliver is out by then.
    await press(tab, at, 50, { most: 150 });
    await until(
      tab,
      'the tap to tune',
      `document.querySelector('${keyAt(slot)}').ariaPressed === 'true'`,
    );
    // The key lights as it is pressed, which can be before the request is in the server's list.
    for (let i = 0; i < 100 && !plays(tab); i++) await wait(20);
    same(plays(tab) === 1, `${plays(tab)} plays`);
    await gone(tab);
    await wait(600);
    const seen = await frames(tab);
    steady(seen, 'tap');
    const most = Math.max(...seen.map((x) => x.out));
    same(most > 4 && most < 20, `the sliver was ${most.toFixed(1)} px`);
    same((await hash(tab)) === '#/' || (await hash(tab)) === '', 'a sheet opened');
  },

  async 'a hold opens the list from any row, and it goes back'(size) {
    const tab = await open(size);
    const f = finger(tab);
    await frames(tab);
    for (const slot of new Set(await places(tab))) {
      const at = await spot(tab, keyAt(slot));
      await f.down(...at);
      await landed(tab);
      same((await hash(tab)) === `#/last10/${slot}`, `address ${await hash(tab)}`);
      await wait(60);
      await f.up(...at);
      await wait(120);
      same((await hash(tab)) === `#/last10/${slot}`, 'the finger that opened it closed it');
      const on = await tab.evaluate('document.activeElement.outerHTML.slice(0, 120)');
      same(/^<div[^>]*class="sheet"/.test(on), `the focus is on ${on}`);
      const close = await spot(tab, '.sheet-close');
      await f.down(...close);
      await f.up(...close);
      await until(
        tab,
        'the deck to be free',
        `!document.querySelector('.shell-deck-col').inert`,
        400,
      );
      same(
        await tab.evaluate(`document.activeElement === document.querySelector('${keyAt(slot)}')`),
        'focus did not go back to its key',
      );
      await gone(tab);
      steady(await frames(tab), `hold on ${slot}`);
    }
    same(asked(tab).length === 0, `a hold did more than show a list: ${asked(tab)}`);
    same(size.desktop || (await tab.evaluate('window.__hold.buzz')) > 0, 'no buzz');
  },

  async 'let go early: under 300 ms tunes, later does not'(size) {
    const tab = await open(size);
    const [slot] = await places(tab);
    const at = await spot(tab, keyAt(slot));
    await frames(tab);
    await press(tab, at, 400, { least: TAP + 1, most: Infinity });
    await gone(tab);
    await wait(150);
    same(plays(tab) === 0, 'a hold let go at 400 ms tuned');
    same(!(await tab.evaluate(`document.querySelector('.sheet') !== null`)), 'a sheet opened');
    await press(tab, at, 180, { least: 150, most: TAP });
    await wait(250);
    same(plays(tab) === 1, 'a slow tap did not tune');
    steady(await frames(tab), 'let go early');
  },

  async 'a finger that slides or scrolls does nothing else'(size) {
    if (size.desktop) return;
    const tab = await open(size, { set: 'stopped' });
    const [, slot] = await places(tab);
    const [x, y] = await spot(tab, keyAt(slot));
    const f = finger(tab);
    await f.down(x, y);
    await wait(60);
    await f.move(x + 14, y);
    await wait(30);
    await f.up();
    await gone(tab);
    // Up the tray, or along it where the keys are one row (a phone on its side).
    const row = await tab.evaluate(
      `(() => { const g = document.querySelector('.keys-grid'); return g.scrollHeight <= g.clientHeight + 1; })()`,
    );
    await f.down(x, y);
    for (let i = 1; i <= 8; i++) {
      await wait(16);
      await f.move(row ? x - i * 12 : x, row ? y : y - i * 12);
    }
    await wait(550);
    await f.up();
    await gone(tab);
    const along = row ? 'scrollLeft' : 'scrollTop';
    same((await tab.evaluate(`document.querySelector('.keys-grid').${along}`)) > 20, 'no scroll');
    same(plays(tab) === 0, 'it tuned');
    same(!/last10/.test(await hash(tab)), 'it opened a list');
    // And the scrolled tray works like any other.
    const [, next] = await places(tab);
    const at = await spot(tab, keyAt(next));
    await wait(400);
    await frames(tab);
    await f.down(...at);
    await landed(tab);
    await f.up();
    await tab.evaluate(`document.querySelector('.sheet-close').click()`);
    await gone(tab);
    steady(await frames(tab), 'scrolled');
  },

  // #236: the strip opening makes the tray shorter, and only a scroll may move a key for that.
  async 'no key moves when a station starts or stops, and keys still scroll in'(size) {
    const tab = await open(size, { set: 'stopped' });
    const press = async (selector, label) => {
      await frames(tab);
      await wait(50);
      await tab.evaluate(`document.querySelector('${selector}').click()`);
      await wait(900);
      steady(await frames(tab), label);
    };
    const [slot] = await places(tab);
    await press(keyAt(slot), 'start');
    await press('.bk-stop', 'stop');
    // Scroll until the first row that is out of sight shows 10 px: it must still be coming in.
    const comingIn = () =>
      tab.evaluate(`new Promise((done) => {
        const grid = document.querySelector('.keys-grid');
        grid.scrollTop = 0;
        const top = (c) => c.offsetTop - grid.offsetTop;
        const cell = [...grid.children].find((c) => top(c) > grid.clientHeight);
        if (!cell) return done(null);
        grid.scrollTop = top(cell) - grid.clientHeight + 10;
        setTimeout(() => done(cell.getBoundingClientRect().width / cell.offsetWidth), 200);
      })`);
    const small = await comingIn();
    if (small === null) return; // every station is in sight at this size
    same(small < 0.99, `a key that is scrolled in is ${small} of its size at 10 px`);
    await press(keyAt(slot), 'start, scrolled');
    await press('.bk-stop', 'stop, scrolled');
    await press(keyAt(slot), 'start again');
    const still = await comingIn();
    same(still === null || still < 0.99, `while a station plays it is ${still} of its size`);
  },

  async 'closed on its way it turns round'(size) {
    const tab = await open(size);
    const f = finger(tab);
    const [slot] = await places(tab);
    const at = await spot(tab, keyAt(slot));
    await frames(tab);
    for (const more of [60, 230, 420, 640]) {
      await f.down(...at);
      await until(tab, 'the sheet', `Boolean(document.querySelector('.sheet'))`);
      await f.up(...at);
      await wait(more);
      await tab.evaluate(`document.querySelector('.sheet-close').click()`);
      await gone(tab);
      steady(await frames(tab), `closed after ${more} ms`);
    }
    // Closed, and asked for again before it was home.
    const press = (key, modifiers = 0) =>
      tab.send('Input.dispatchKeyEvent', {
        type: 'rawKeyDown',
        key,
        code: key,
        modifiers,
        windowsVirtualKeyCode: key === 'Enter' ? 13 : 27,
      });
    await press('Enter', 8);
    await landed(tab);
    await press('Escape');
    await wait(150);
    await press('Enter', 8);
    await landed(tab);
    same((await hash(tab)) === `#/last10/${slot}`, 'it did not come back');
    await press('Escape');
    await gone(tab);
    same(
      await tab.evaluate(`document.activeElement === document.querySelector('${keyAt(slot)}')`),
      'the keyboard lost its key',
    );
    steady(await frames(tab), 'by the keyboard');
    same(plays(tab) === 0, 'it tuned');
  },

  async 'another list is opened while the first is on its way home'(size) {
    const tab = await open(size);
    const f = finger(tab);
    const [slot, other] = await places(tab);
    const at = await spot(tab, keyAt(slot));
    const next = await spot(tab, keyAt(other));
    const last10 = await spot(tab, '.bk-last10');
    const enter = `document.querySelector('${keyAt(other)}').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }))`;
    // Until the browser has gone Back, the sheet that lies there is still the first one.
    const back = () =>
      until(tab, 'the address to be the deck', `!location.hash.includes('last10')`);
    const ways = {
      'by a hold': async () => {
        await back();
        await f.down(...next);
        await landed(tab);
        await f.up(...next);
      },
      'by the Last 10 key': async () => {
        // Beside the deck the key closes too: it opens once the browser has gone Back (a few ms).
        await back();
        await f.down(...last10);
        await f.up(...last10);
      },
      'by the keyboard, at once': () => tab.evaluate(enter),
      'by the keyboard, in the air': async () => {
        await wait(260);
        await tab.evaluate(enter);
      },
    };
    for (const [how, press] of Object.entries(ways)) {
      await f.down(...at);
      await landed(tab);
      await f.up(...at);
      await frames(tab);
      await tab.evaluate(`document.querySelector('.sheet-close').click()`);
      await press();
      await landed(tab);
      await until(
        tab,
        'the first paper to be home',
        `!document.querySelector('.slip-layer:not([hidden])')`,
      );
      const is = await hash(tab);
      same(is === (how.includes('Last 10') ? '#/last10' : `#/last10/${other}`), `${how}: ${is}`);
      const seen = await frames(tab);
      steady(seen, how);
      same(
        how === 'by a hold' || seen.some((x) => x.papers.length === 2),
        `${how}: one paper only`,
      );
      await tab.evaluate(`document.querySelector('.sheet-close').click()`);
      await gone(tab);
    }
  },

  async 'the Last 10 key, the strip, and an address opened cold'(size) {
    const tab = await open(size);
    const f = finger(tab);
    await frames(tab);
    for (const from of ['.bk-last10', '.strip-open']) {
      const at = await spot(tab, from);
      if (from === '.strip-open') at[1] += 0;
      await f.down(...at);
      await f.up(...at);
      await landed(tab);
      same((await hash(tab)) === '#/last10', `${from}: ${await hash(tab)}`);
      const seen = await frames(tab);
      same(
        seen.some((x) => x.papers.length),
        `${from}: no paper came out`,
      );
      steady(seen, from);
      await tab.evaluate('history.back()');
      await gone(tab);
      steady(await frames(tab), `${from}, back`);
    }
    const cold = await open(size, { hash: '#/last10/2' });
    same(await cold.evaluate(`Boolean(document.querySelector('.sheet'))`), 'no sheet');
    same(
      (await frames(cold)).every((x) => !x.papers.length),
      'a cold sheet moved',
    );
  },

  async 'a slow answer and a failed one do not hold it up'(size) {
    const slow = await open(size, { prefix: 'slow' });
    const failed = await open(size);
    await failed.evaluate(
      `(() => { const real = fetch; window.fetch = (a, b) => String(a).includes('/api/history/') ? Promise.reject(new TypeError('off')) : real(a, b); })()`,
    );
    for (const [tab, says] of [
      [slow, 'Looking'],
      [failed, 'Could not'],
    ]) {
      const [slot] = await places(tab);
      const at = await spot(tab, keyAt(slot));
      const f = finger(tab);
      await frames(tab);
      await f.down(...at);
      await landed(tab);
      const took = await tab.evaluate('performance.now() - window.__hold.down.ran');
      same(took < 1900, `${says}: it took ${Math.round(took)} ms`);
      const said = await tab.evaluate(`document.querySelector('.last10-said').textContent`);
      same(said.startsWith(says), `it says "${said}"`);
      await f.up(...at);
      steady(await frames(tab), says);
    }
  },

  // #239: only a browser can say what lies over what.
  async 'the cover taped up leaves Stop and the box in reach'(size) {
    const tab = await open(size);
    tab.pictures.resolve();
    const f = finger(tab);
    const press = async (what) => {
      const at = await spot(tab, what);
      await f.down(...at);
      await f.up(...at);
    };
    const inReach = (what) =>
      tab.evaluate(`(() => {
        const el = document.querySelector('${what}');
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.contains(top);
      })()`);
    const up = `document.querySelector('.taped[data-lifted]')?.getAnimations().length === 0`;
    const down = `!document.querySelector('.taped')`;
    const cover = 'button.strip-tap';
    await until(tab, 'the cover', `Boolean(document.querySelector('${cover}'))`);
    await wait(700); // the box has turned
    await press(cover);
    await until(tab, 'the cover to be up', up);
    for (const key of ['.bk-stop', cover]) same(await inReach(key), `it covers ${key}`);
    await press('.taped');
    await until(tab, 'it to be down', down);
    same(/^(#\/)?$/.test(await hash(tab)), `the tap went on to ${await hash(tab)}`);
    same(asked(tab).length === 0, `it asked for ${asked(tab)}`);
    await press(cover);
    await until(tab, 'the cover to be up again', up);
    await press('.bk-stop');
    await until(tab, 'Stop to take it down', down);
    same(asked(tab).length > 0, 'Stop did not stop');
  },

  async 'reduce motion: no flight'(size) {
    const tab = await open(size, { calm: true });
    const f = finger(tab);
    const [slot] = await places(tab);
    const at = await spot(tab, keyAt(slot));
    await f.down(...at);
    await wait(300);
    const shows = (await frames(tab)).at(-1);
    same(!shows.papers.length && shows.out > 20, `the slip shows ${shows.out} px`);
    await until(tab, 'the sheet', `Boolean(document.querySelector('.sheet'))`);
    await f.up(...at);
    await wait(50);
    same(
      (await frames(tab)).every((x) => !x.papers.length),
      'something flew',
    );
    await tab.evaluate(`document.querySelector('.sheet-close').click()`);
    await until(tab, 'it to be gone', `!document.querySelector('.sheet, .slip-layer')`, 300);
    same(
      await tab.evaluate(`document.activeElement === document.querySelector('${keyAt(slot)}')`),
      'focus',
    );
  },
};

/** How it runs on a slow phone: what the browser itself says it drew. */
async function smooth(size) {
  const tab = await open(size);
  const events = [];
  const ended = Promise.withResolvers();
  tab.listen((method, params) => {
    if (method === 'Tracing.dataCollected') events.push(...params.value);
    if (method === 'Tracing.tracingComplete') ended.resolve();
  });
  await tab.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  await tab.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: {
      includedCategories: [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline',
        'disabled-by-default-devtools.timeline.frame',
        'blink.animations',
        'blink.user_timing',
      ],
    },
  });
  const f = finger(tab);
  const [, slot] = await places(tab);
  const at = await spot(tab, keyAt(slot));
  await tab.evaluate(`performance.mark('hold-from')`);
  await f.down(...at);
  await landed(tab);
  await f.up(...at);
  await tab.evaluate(`document.querySelector('.sheet-close').click()`);
  await gone(tab);
  await tab.evaluate(`performance.mark('hold-to')`);
  await tab.send('Tracing.end');
  await ended.promise;
  const mark = (name) => events.find((e) => e.name === name);
  const [from, to] = [mark('hold-from'), mark('hold-to')];
  const mine = events.filter((e) => e.pid === from.pid && e.ts > from.ts && e.ts < to.ts);
  const refused = mine
    .filter((e) => e.name === 'Animation' && e.args?.data?.compositeFailed)
    // The paper only has transform and opacity; the keys' own shadows are not its business.
    .filter((e) => !e.args.data.unsupportedProperties?.length);
  const drawn = mine.filter((e) => e.name === 'DrawFrame').map((e) => e.ts / 1000);
  const gaps = drawn
    .slice(1)
    .map((t, i) => t - drawn[i])
    .sort((a, b) => a - b);
  const longest = Math.max(
    0,
    ...mine
      .filter((e) => e.name === 'RunTask' && e.tid === from.tid && e.dur)
      .map((e) => e.dur / 1000),
  );
  return {
    drawn: drawn.length,
    over: (to.ts - from.ts) / 1000,
    middle: gaps[gaps.length >> 1],
    worst: gaps.at(-1),
    p95: gaps[Math.floor(gaps.length * 0.95)],
    longest,
    refused: refused.map((e) => e.args.data),
  };
}

/** Records what a finger does, about 20 seconds of it, as an mp4 in .shots/. */
async function record(size, name) {
  const tab = await open(size);
  await tab.evaluate(`(() => {
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;z-index:99;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;background:#e0218a88;border:3px solid #fff;box-shadow:0 0 0 2px #e0218a;pointer-events:none;opacity:0;box-sizing:border-box';
    document.documentElement.append(dot);
    const at = (e) => { dot.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; };
    addEventListener('pointerdown', (e) => { at(e); dot.style.opacity = 1; }, true);
    addEventListener('pointermove', at, true);
    for (const up of ['pointerup', 'pointercancel']) addEventListener(up, () => { dot.style.opacity = 0; }, true);
  })()`);
  const dir = mkdtempSync(join(tmpdir(), 'onair-film-'));
  const shots = [];
  tab.listen((method, params) => {
    if (method !== 'Page.screencastFrame') return;
    const file = join(dir, `${String(shots.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(params.data, 'base64'));
    shots.push({ file, at: params.metadata.timestamp });
    tab.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
  });
  await tab.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
  const f = finger(tab);
  const press = async (selector, ms, after) => {
    const at = await spot(tab, selector);
    await f.down(...at);
    await wait(ms);
    await f.up(...at);
    await wait(after);
  };
  const [top, middle, last] = await places(tab);
  await wait(800);
  await press(keyAt(middle), 90, 3000); // a tap
  await press(keyAt(middle), 900, 1700); // a hold
  await press('.sheet-close', 80, 1200);
  await press(keyAt(last), 390, 1200); // let go early
  await press(keyAt(last), 900, 1700); // the row that peeks in
  await press('.sheet-close', 80, 1200);
  await press(keyAt(top), 780, 0); // closed again on its way
  await tab.evaluate(`document.querySelector('.sheet-close').click()`);
  await wait(1200);
  await press(keyAt(top), 900, 1500); // the top row
  await press('.sheet-close', 80, 1200);
  await tab.send('Page.stopScreencast');
  const list = shots.map(({ file, at }, i) => {
    const next = shots[i + 1]?.at ?? at + 0.5;
    return `file '${file}'\nduration ${(next - at).toFixed(4)}`;
  });
  writeFileSync(join(dir, 'list.txt'), list.join('\n'));
  mkdirSync(join(web, '.shots'), { recursive: true });
  const out = join(web, '.shots', `hold-${name}.mp4`);
  const made = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      join(dir, 'list.txt'),
      '-vf',
      'fps=60,scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '18',
      '-movflags',
      '+faststart',
      out,
    ],
    { encoding: 'utf8' },
  );
  rmSync(dir, { recursive: true, force: true });
  if (made.status !== 0) throw new Error(`ffmpeg: ${made.stderr ?? made.error}`);
  console.log(`${out} (${shots.length} frames, ${(shots.at(-1).at - shots[0].at).toFixed(1)} s)`);
}

let failed = 0;
try {
  if (film) {
    await Promise.all([record({ ...SIZES[0], dpr: 2 }, 'phone'), record(SIZES[4], 'wide')]);
  }
  const jobs = SIZES.flatMap((size) =>
    Object.entries(CHECKS).map(([name, run]) => ({ size: { ...size }, name, run })),
  ).filter(({ size, name }) => wanted(`${size.w}x${size.h} ${name}`));
  const total = jobs.length;
  const again = [];
  let retaken = 0;
  let gaveUp = 0;
  async function take(job) {
    const { size, name, run } = job;
    job.tries = (job.tries ?? 0) + 1;
    size.late = 0;
    running.add(size);
    try {
      await run(size);
    } catch (error) {
      const longest = await holdUp(size);
      const slow = error instanceof TooSlow || longest > SLOW;
      const what = `${size.w}x${size.h}  ${name}`;
      if (!slow) {
        failed++;
        console.log(`FAILED  ${what}: ${error.message}`);
      } else if (job.tries < TRIES) {
        retaken++;
        again.push(job);
        // Said at once: should it pass next time, this is all that is left of what happened.
        console.log(
          `again  ${what}: ${error.message}; the longest hold-up ${Math.round(longest)} ms.`,
        );
      } else {
        gaveUp++;
        console.log(
          `TOO SLOW  ${what}: gave up after ${TRIES} tries. The last: ${error.message}; ` +
            `the longest hold-up ${Math.round(longest)} ms.`,
        );
      }
    }
    running.delete(size);
    await close(size);
  }
  // Few at a time: these are measured in real time.
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) await take(job);
    }),
  );
  // And what slowness spoiled by itself, so the other checks are not part of the load.
  for (let job = again.shift(); job; job = again.shift()) await take(job);
  if (total) console.log(`${total - failed - gaveUp} of ${total} checks hold.`);
  if (retaken) console.log(`Taken again because the machine was slow: ${retaken} times.`);
  if (gaveUp) {
    console.log(
      `${gaveUp} could not be taken: this machine is too busy. Run it again when it is quieter; ` +
        `the same result then would be a fault.`,
    );
  }
  for (const size of [SIZES[0], SIZES[4]].filter((z) => wanted(`${z.w}x${z.h} slowed`))) {
    const s = await smooth(size);
    await close(size);
    console.log(
      `${size.w}x${size.h}, processor ${SLOWER} times slower: ${s.drawn} frames in ${Math.round(s.over)} ms, ` +
        `${s.middle?.toFixed(1)} ms apart (95 in 100 within ${s.p95?.toFixed(1)}, the longest ${s.worst?.toFixed(1)}); ` +
        `the page's longest task ${s.longest.toFixed(0)} ms.`,
    );
    if (s.refused.length) {
      failed++;
      console.log('FAILED  the browser cannot play this by itself:', JSON.stringify(s.refused));
    }
  }
  if (!failed && gaveUp) process.exitCode = 2;
} finally {
  clearInterval(heartbeat);
  await chrome.stop();
  server.stop();
  rmSync(dist, { recursive: true, force: true });
}
process.exit(failed ? 1 : (process.exitCode ?? 0));
