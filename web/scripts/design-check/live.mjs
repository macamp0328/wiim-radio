// What the checks that watch a moving page share (hold-check.mjs, motion-check.mjs): the built page in
// headless Chrome, a finger, a line for every frame, and "too slow, take it again".
//
// A busy Mac stretches a press, delivers a finger late and drops frames. A press is judged by when the
// page itself saw the touch and the release, and a check that failed while the page or this script was
// being run late is taken again, by itself, a few times.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { startChrome } from './chrome.mjs';
import { serve } from './server.mjs';

/** How often a check is taken before giving up on a slow machine. */
const TRIES = 5;
/** Without a frame for this long, or this late with a finger: not run properly. A quiet Mac takes 17 ms
    for a frame and a few for the rest. */
const SLOW = 50;
/** The keys' own limit (LONG_PRESS_MS in StationKey.tsx): from here a press is a hold. */
const LONG = 500;
/** Few at a time: these are measured in real time. */
const AT_ONCE = 8;

/** This device has had the welcome letter (SEEN_KEY in features/welcome/seen.ts). */
export const BEEN_HERE = `localStorage.setItem('welcome-closed', '2026-12-30')`;

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The press the check meant could not be made: not a fault in the page. */
export class TooSlow extends Error {}

export const same = (ok, what) => {
  if (!ok) throw new Error(what);
};

/** In the page, `window.__live`: what it saw of a press, how late its frames were, and `look()` for each. */
const watcher = (look) => `(() => {
  const w = (window.__live = { frames: [], buzz: 0, last: 0, worst: 0, down: null, press: null });
  // What the page itself saw of a press: "held" by the events' own times, which is what the keys go
  // by, and "ran" between the two being handled, which is what their hold timer goes by.
  addEventListener('pointerdown', (e) => { w.down = { stamp: e.timeStamp, ran: performance.now() }; w.press = null; }, true);
  addEventListener('pointerup', (e) => { if (w.down) w.press = { held: e.timeStamp - w.down.stamp, ran: performance.now() - w.down.ran }; }, true);
  Object.defineProperty(navigator, 'vibrate', { value: () => { w.buzz++; return true; } });
  const look = ${look};
  const tick = (t) => {
    if (w.last) w.worst = Math.max(w.worst, t - w.last);
    w.last = t;
    w.frames.push({ t, ...look(t) });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

/**
 * Builds the page, serves it and starts Chrome. `look` is the source of a function that runs in the
 * page on every frame and answers with what is worth writing down.
 */
export async function startLive({ web, prefix: own, look }) {
  const dist = mkdtempSync(join(tmpdir(), `onair-${own}-`));
  await build({ root: web, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
  const server = await serve(dist);
  const chrome = await startChrome();
  const source = watcher(look);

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

  /**
   * `init`: a script of the check's own, in the page before anything else. `first`: somebody who has
   * never been here, so the public site brings its welcome letter (#571).
   */
  async function open(
    size,
    { set = 'house', prefix = own, calm = false, hash = '#/', init, ready, first = false } = {},
  ) {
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
    if (!first) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: BEEN_HERE });
    if (init) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: init });
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source });
    const host = `${prefix}${names++}--${set}`;
    await tab.send('Page.navigate', { url: server.url(host, hash) });
    await until(tab, 'the keys', ready ?? `document.querySelectorAll('.stkey').length > 0`);
    await tab.evaluate('document.fonts.ready.then(() => 1)');
    await wait(prefix === 'slow' ? 200 : 500);
    await tab.evaluate('window.__live.worst = 0'); // loading is slow on any machine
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
      tab.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: 1,
        clickCount: 1,
      });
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

  /** A press of about `ms`, taken only if the page saw it last `least` to `most` ms, and no hold. */
  async function press(tab, at, ms, { least = 0, most }) {
    const f = finger(tab);
    await f.down(...at);
    await wait(ms);
    await f.up(...at);
    await until(tab, 'the release', 'Boolean(window.__live.press)');
    const { held, ran } = await tab.evaluate('window.__live.press');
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
        .evaluate('Math.max(window.__live.worst, performance.now() - window.__live.last)')
        .catch(() => 0);
      worst = Math.max(worst, seen);
    }
    return worst;
  }

  /** Where to press an element, and what its key is. */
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
  const hash = (tab) => tab.evaluate('location.hash');
  const frames = (tab) => tab.evaluate('window.__live.frames.splice(0)');

  /**
   * Takes every check at every size, says how each went, and answers how many failed and how many
   * could not be taken. A check whose `at(size)` says no is left out at that size.
   */
  async function take(checks, { sizes, wanted }) {
    const jobs = sizes
      .flatMap((size) =>
        Object.entries(checks).map(([name, run]) => ({ size: { ...size }, name, run })),
      )
      .filter(
        ({ size, name, run }) => (run.at?.(size) ?? true) && wanted(`${size.w}x${size.h} ${name}`),
      );
    const total = jobs.length;
    const again = [];
    let failed = 0;
    let retaken = 0;
    let gaveUp = 0;
    const one = async (job) => {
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
    };
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let job = jobs.shift(); job; job = jobs.shift()) await one(job);
      }),
    );
    // And what slowness spoiled by itself, so the other checks are not part of the load.
    for (let job = again.shift(); job; job = again.shift()) await one(job);
    if (total) console.log(`${total - failed - gaveUp} of ${total} checks hold.`);
    if (retaken) console.log(`Taken again because the machine was slow: ${retaken} times.`);
    if (gaveUp) {
      console.log(
        `${gaveUp} could not be taken: this machine is too busy. Run it again when it is quieter; ` +
          `the same result then would be a fault.`,
      );
    }
    return { failed, gaveUp };
  }

  async function stop() {
    clearInterval(heartbeat);
    await chrome.stop();
    server.stop();
    rmSync(dist, { recursive: true, force: true });
  }

  return { server, open, close, until, finger, press, spot, hash, frames, take, stop };
}
