// Does anything on the page jump, blink or stay behind when a motion is interrupted? Builds the page,
// plays the unhappy paths in headless Chrome and reads the moving parts on every frame.
//
//   npm run check:motion               under a minute
//   npm run check:motion -- 427 panel  only the scenes whose name or size has these words
//
// Three faults (docs/agents/web.md, "Motion"):
//   a jump      a part went much further in one frame than in the frames on either side of it
//   a blink     a part was plainly there and gone on the next frame, or the other way round
//   a leftover  an animation, a copy or a style of the motion's own, still there when it is over
//
// The check checks itself: scenes with a fault put into the page have to find it.
// Exit 1 is a fault. Exit 2 is no fault found, but the machine was too slow to take every scene.
import { fileURLToPath } from 'node:url';
import { same, startLive, TooSlow, wait } from './design-check/live.mjs';

const web = process.env.MOTION_WEB ?? fileURLToPath(new URL('..', import.meta.url));
const words = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const wanted = (line) => words.every((word) => line.includes(word));
const SIZES = [
  { w: 427, h: 817, dpr: 3 }, // the Pixel
  { w: 390, h: 844, dpr: 3 },
  { w: 360, h: 640, dpr: 3 },
  { w: 897, h: 295, dpr: 2.25 }, // on its side
  { w: 1180, h: 820, dpr: 2, desktop: true },
];
const upright = (size) => size.w < 560;

/** The parts a scene watches (`watch`): where each is on this frame, how tall it lies, how much it shows. */
const LOOK = `() => {
  const parts = {};
  for (const what of window.__watched ?? []) {
    const el = document.querySelector(what);
    if (!el) { parts[what] = null; continue; }
    const r = el.getBoundingClientRect();
    let shows = getComputedStyle(el).visibility === 'visible' ? 1 : 0;
    for (let up = el; up && shows; up = up.parentElement) shows *= Number(getComputedStyle(up).opacity);
    parts[what] = { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, tall: el.offsetHeight, shows };
  }
  return { parts, strip: document.querySelector('.strip')?.dataset.state };
}`;

/**
 * The phone's speaker, as a check tells it: `__audio.say('waiting')`. A stream starts by itself after
 * `__startMs`. (No stream is ever really asked for: nothing leaves this machine.)
 */
const SPEAKER = `(() => {
  window.__startMs = 40;
  window.Audio = function (quiet) {
    const el = new EventTarget();
    const has = {};
    const say = (event) => el.dispatchEvent(new Event(event));
    let asked = 0;
    Object.assign(el, {
      paused: true, ended: false, preload: '', loop: false, currentTime: 0, said: '',
      getAttribute: (name) => has[name] ?? null,
      removeAttribute: (name) => { delete has[name]; },
      load() {},
      async play() {
        el.paused = false;
        const mine = ++asked;
        if (!quiet) setTimeout(() => { if (mine === asked) el.say('playing'); }, window.__startMs);
      },
      pause() { asked++; if (!el.paused) { el.paused = true; setTimeout(() => say('pause')); } },
      say(event) { el.said = event; say(event); },
    });
    Object.defineProperty(el, 'src', { set: (url) => { has.src = url; }, get: () => has.src ?? '' });
    if (!quiet) window.__audio = el;
    return el;
  };
})()`;

const live = await startLive({ web, prefix: 'motion', look: LOOK });
const { open, until, finger, spot, frames } = live;

/** The server has one song more in every list, once `__new` is set. */
const NEWEST = `(() => {
        const real = window.fetch;
        window.fetch = async (url, options) => {
          const answer = await real(url, options);
          if (!window.__new || !/\\/api\\/history\\//.test(String(url))) return answer;
          const said = await answer.json();
          said.entries.unshift({ ...said.entries[0], title: 'The very newest', artist: 'Somebody', started: said.entries[0].started + 200, seen: said.entries[0].seen + 200 });
          return new Response(JSON.stringify(said), { status: 200, headers: { 'Content-Type': 'application/json' } });
        };
      })()`;

/** Watch these from now on. */
async function watch(tab, ...parts) {
  await tab.evaluate(`window.__watched = ${JSON.stringify(parts)}`);
  await wait(60);
  await frames(tab);
  await wait(50); // a few frames of how it was before
}

/** A step is a jump when it is longer than this, in px, and this many times those beside it. */
const FAR = 10;
const TIMES = 4;
/** On and off the page: what shows this much is plainly there, and this little is as good as gone. */
const THERE = 0.5;
const GONE = 0.08;

/** How fast each side of a part went between two frames, in px for a frame of 60 a second. */
const speed = (a, b, time) =>
  Math.max(...['x', 'y', 'w', 'h'].map((k) => Math.abs(a[k] - b[k]))) / Math.max(1, time / 16.7);

/** Every jump and blink of a part, in words. */
function faults(seen, what) {
  const found = [];
  const at = seen.map((frame) => frame.parts[what]);
  const step = (i) => (at[i - 1] && at[i] ? speed(at[i - 1], at[i], seen[i].t - seen[i - 1].t) : 0);
  for (let i = 1; i < seen.length; i++) {
    const [was, is] = [at[i - 1]?.shows ?? 0, at[i]?.shows ?? 0];
    const when = `${Math.round(seen[i].t - seen[0].t)} ms in`;
    if (was > THERE && is < GONE) found.push(`${what} was gone in one frame, ${when}`);
    else if (is > THERE && was < GONE) found.push(`${what} was there in one frame, ${when}`);
    if (Math.min(was, is) < GONE) continue; // nobody sees where it goes
    const far = step(i);
    if (far > FAR && far > TIMES * Math.max(step(i - 1), i + 1 < seen.length ? step(i + 1) : 0))
      found.push(`${what} jumped ${far.toFixed(0)} px, ${when}`);
  }
  return found;
}

/** No fault in any of these parts. */
const clean = (seen, where, ...parts) => {
  const found = parts.flatMap((what) => faults(seen, what));
  same(!found.length, `${where}: ${found.join('; ')}`);
};

/**
 * What a motion can leave behind: an animation from script that still runs or holds, a copy laid on
 * the page, an inline style that moves or hides. The little figures go by plans of their own, so not theirs.
 */
const strewn = (tab) =>
  tab.evaluate(`(() => {
    const name = (el) => el.tagName.toLowerCase() + [...el.classList].map((c) => '.' + c).join('');
    const theirs = (el) => el.closest('[class^="fig"], [class*=" fig"]');
    const left = document.getAnimations()
      .filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))
      .map((a) => a.effect?.target).filter((el) => el && !theirs(el)).map((el) => 'an animation on ' + name(el));
    for (const el of document.body.children) left.push('a copy, ' + name(el));
    for (const el of document.querySelectorAll('[style]')) {
      if (theirs(el)) continue;
      const own = ['transform', 'translate', 'rotate', 'scale', 'opacity', 'visibility', 'will-change'].filter((p) => el.style.getPropertyValue(p));
      if (own.length) left.push('a style (' + own.join(', ') + ') on ' + name(el));
    }
    return left;
  })()`);

/** Nothing is on the page now that was not there `before`, which is what `strewn` said then. */
async function tidy(tab, before) {
  const was = [...before];
  const left = (await strewn(tab)).filter((one) => {
    const known = was.indexOf(one);
    if (known >= 0) was.splice(known, 1);
    return known < 0;
  });
  same(!left.length, `left behind: ${left.join('; ')}`);
}

const settled = (tab) =>
  until(
    tab,
    'the sheet to lie still',
    `document.querySelector('.sheet') && !document.querySelector('.sheet-window[data-moving]')`,
  );

const click = (tab, selector) =>
  tab.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
/** The keys of stations that do not play, in the tray's order. */
const others = (tab) =>
  tab.evaluate(
    `[...document.querySelectorAll('.stkey')].filter((k) => k.dataset.playing !== 'true' && k.dataset.tuning !== 'true').map((k) => '.stkey[data-station="' + k.dataset.station + '"]')`,
  );
/** The public site, where this phone plays, with a station on and everything about it at rest. */
async function onAir(size, options = {}) {
  const tab = await open(size, { set: 'hosted', init: SPEAKER, ...options });
  const [key] = await others(tab);
  await click(tab, key);
  await until(
    tab,
    'the station',
    `document.querySelector('.strip').dataset.state === 'playing' && !document.querySelector('.tune')`,
  );
  await wait(900); // the box has turned to its cover, if there is one
  return tab;
}
/** A station that sends covers is on, and its cover shows in the box. */
async function withCover(size, options = {}) {
  const tab = await open(size, { set: 'house', init: SPEAKER, ...options });
  tab.pictures.resolve();
  await until(tab, 'a cover in the box', `Boolean(document.querySelector('button.strip-tap'))`);
  await wait(1200);
  return tab;
}
/** What waits five to ten seconds comes after one: the screensaver's first cover. */
const SOON = `(() => {
  const real = window.setTimeout;
  window.setTimeout = (run, ms, ...rest) => real(run, ms > 5000 && ms <= 10000 ? 1000 : ms, ...rest);
})()`;
/** It is nine on a winter night, with the moon out. */
const NIGHT = `(() => {
  const by = Date.parse('2026-12-20T21:00:00-05:00') - Date.now();
  const Real = Date;
  window.Date = class extends Real {
    constructor(...of) { super(...(of.length ? of : [Real.now() + by])); }
    static now() { return Real.now() + by; }
  };
})()`;
/** The screensaver over the public site, with a station on. */
async function saver(size, options = {}, from = onAir) {
  const tab = await from(size, options);
  tab.pictures.resolve();
  await tab.evaluate(`location.hash = '#/screensaver'`);
  await until(tab, 'the screensaver', `document.querySelectorAll('.saver [data-face]').length > 5`);
  await wait(900);
  return tab;
}
/** Where the little figure is and how much of it shows over its ledge, on every frame. */
const GANG = `(() => {
  window.__gang = [];
  // Always in the same order: one that jumps from the strip to a key goes to another place in the page.
  let met = 0;
  const each = () => {
    const all = [...document.querySelectorAll('.fig')];
    for (const el of all) el.nth ??= met++;
    return all.sort((a, b) => a.nth - b.nth);
  };
  window.__where = () => each().map((el) => {
    const at = el.getBoundingClientRect();
    const body = el.querySelector('.fig-body').getBoundingClientRect();
    const there = getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).opacity !== '0';
    const cut = getComputedStyle(el).clipPath !== 'none' || !there;
    const shows = !there ? 0 : cut ? Math.max(0, Math.min(1, (at.y - 5 - body.top) / body.height)) : 1;
    const under = [...document.querySelectorAll('.stkey')]
      .map((key) => key.getBoundingClientRect())
      .find((key) => at.x > key.left && at.x < key.right && Math.abs(at.y - key.top) < 20);
    return { t: performance.now(), x: at.x, y: at.y, shows, floor: under?.top ?? null };
  });
  (function read() { if (document.querySelector('.fig')) window.__gang.push(window.__where()); requestAnimationFrame(read); })();
})()`;
/** They come once in minutes. This one comes at once, as when they are switched on in More: for a walk. */
const HELLO = `localStorage.setItem('figures-due', '0')`;
/** The deck with a little figure on it. */
async function withFigure(size, watched = GANG) {
  const tab = await open(size, { set: 'house', init: `${SPEAKER};${HELLO}` });
  await tab.evaluate(watched);
  await until(tab, 'a figure', `Boolean(document.querySelector('.fig'))`);
  await wait(500);
  return tab;
}
const DECK = ['.strip', '.strip-title', '.strip-box', '.light-tube', '.keys-grid', '.shell-light'];

/** Somebody who has never been here: the welcome letter comes up (#571). It is watched from the start. */
const LETTER = '.welcome-sheet';
const MOUTH = '.welcome-mouth';
async function greeted(size) {
  const watched = [LETTER, MOUTH, '.shell-strip', '.keys-grid', '.shell-light', '.bk-stop'];
  const init = `${SPEAKER}; window.__watched = ${JSON.stringify(watched)}`;
  const tab = await open(size, { set: 'hosted', first: true, init });
  await until(tab, 'the letter', `Boolean(document.querySelector('${LETTER}'))`);
  return tab;
}
const top = (part) => part.y - part.h / 2;
const foot = (part) => part.y + part.h / 2;
/** The frames with the letter on them. It is drawn before it comes up and after it has gone down, out of sight. */
function lettered(seen, whole = true) {
  const has = seen.filter((f) => f.parts[LETTER]?.shows);
  same(has.length > 5, 'the letter was hardly there, so this says nothing');
  const out = (f) => top(f.parts[LETTER]) >= foot(f.parts[MOUTH]) - 1;
  if (whole) same(out(has[0]), 'it was there in one frame, and did not come up');
  return { has, out };
}
/** Down, or it would have been on the next frame: it is at its fastest as it goes. */
function wentDown({ has, out }) {
  const [was, last] = has.slice(-2);
  const step = ((top(last.parts[LETTER]) - top(was.parts[LETTER])) / (last.t - was.t)) * 25;
  const left = foot(last.parts[MOUTH]) - top(last.parts[LETTER]);
  same(out(last) || left < step, `it was gone with ${left.toFixed(0)} px of it still to be seen`);
}
/** It lies still where it belongs, and Stop can be pressed. */
const letterRests = async (tab) => {
  await until(
    tab,
    'the letter to lie still',
    `!document.querySelector('${LETTER}').getAnimations().length`,
  );
  await wait(80);
};
const letterGone = (tab) =>
  until(tab, 'the letter to be off the page', `!document.querySelector('.welcome')`);
const stopIsFree = (tab) =>
  tab.evaluate(`(() => {
    const r = document.querySelector('.bk-stop').getBoundingClientRect();
    return Boolean(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.bk-stop'));
  })()`);

const at = (sizes, scene) => Object.assign(scene, { at: sizes });

const SCENES = {
  'the welcome letter comes up, and goes down by its button': async (size) => {
    const tab = await greeted(size);
    const before = await strewn(tab);
    await letterRests(tab);
    const up = await frames(tab);
    const { has: rising } = lettered(up);
    clean(rising, 'on its way up', LETTER);
    clean(rising, 'the deck beside it', '.shell-strip', '.keys-grid', '.shell-light');
    same(await stopIsFree(tab), 'it lies on Stop');
    await wait(400); // the creature is on it
    await click(tab, '.welcome-close');
    await letterGone(tab);
    const going = lettered(await frames(tab), false);
    clean(going.has, 'on its way down', LETTER);
    wentDown(going);
    await tidy(tab, before);
  },

  'the welcome letter follows a finger: back up when let go early, and down': async (size) => {
    const tab = await greeted(size);
    const before = await strewn(tab);
    await letterRests(tab);
    await wait(300);
    await frames(tab);
    // At the foot of the paper, between the links and the button: that never scrolls.
    const [x, y] = await tab.evaluate(`(() => {
      const r = document.querySelector('.welcome-foot').getBoundingClientRect();
      return [r.left + 9, r.top + 12];
    })()`);
    const f = finger(tab);
    const pull = async (far) => {
      await f.down(x, y);
      for (let by = 6; by <= far; by += 6) await f.move(x, y + by);
      await wait(120); // it is held there: no throw
      await f.move(x, y + far);
      await f.up(x, y + far);
    };
    const rest = top((await tab.evaluate(`(${LOOK})()`)).parts[LETTER]);
    await pull(48);
    await wait(500);
    const back = (await frames(tab)).filter((one) => one.parts[LETTER]);
    const low = Math.max(...back.map((one) => top(one.parts[LETTER])));
    same(low > rest + 30, `the finger took it ${(low - rest).toFixed(0)} px down`);
    clean(back, 'back up', LETTER);
    same(Math.abs(top(back.at(-1).parts[LETTER]) - rest) < 1, 'it is not where it was');
    await tidy(tab, before);
    await pull(size.h < 400 ? 90 : 120);
    await letterGone(tab);
    const going = lettered(await frames(tab), false);
    clean(going.has, 'on its way down', LETTER);
    wentDown(going);
    await tidy(tab, before);
  },

  'a station pressed while the welcome letter comes up plays, and the letter rides on the strip':
    async (size) => {
      const tab = await greeted(size);
      await wait(120);
      const [x, y] = await spot(tab, '.stkey[data-station]');
      const f = finger(tab);
      await f.down(x, y);
      await wait(60);
      await f.up(x, y);
      await until(
        tab,
        'the station',
        `document.querySelector('.strip').dataset.state === 'playing' && !document.querySelector('.tune')`,
      );
      await wait(900);
      const seen = await frames(tab);
      const { has } = lettered(seen);
      same(seen.at(-1).parts[LETTER]?.shows, 'the letter went away');
      clean(has, 'as the station starts', LETTER);
      same(await stopIsFree(tab), 'it lies on Stop');
      if (!upright(size)) return;
      // A frame is looked at before the letter is laid for it, so it is held against the strip of the one before.
      for (let i = 1; i < has.length; i++) {
        const [mouth, strip] = [has[i].parts[MOUTH], has[i - 1].parts['.shell-strip']];
        const off = Math.abs(foot(mouth) - 2 - top(strip));
        same(off < 1.5, `it was ${off.toFixed(1)} px off the strip`);
      }
      const rode = top(has[0].parts['.shell-strip']) - top(has.at(-1).parts['.shell-strip']);
      same(rode > 40, `the strip grew by ${rode.toFixed(0)} px, so this says nothing`);
    },

  // Its limit once went with the screen's "covered", and a long list grew on the first frame home.
  'Last 10 keeps its height all the way home': at(upright, async (size) => {
    const tab = await open(size);
    const press = finger(tab);
    const before = await strewn(tab);
    const key = await spot(tab, '.bk-last10');
    await press.down(...key);
    await press.up(...key);
    await settled(tab);
    await until(tab, 'the songs', `document.querySelectorAll('.last10-list > li').length > 5`);
    await wait(400);
    await watch(tab, '.sheet', '.strip', '.shell-light', '.keys-grid');
    await tab.evaluate(`document.querySelector('.sheet-close').click()`);
    await until(tab, 'it to be home', `!document.querySelector('.sheet')`);
    const seen = await frames(tab);
    const tall = [...new Set(seen.flatMap((f) => f.parts['.sheet']?.tall ?? []))];
    same(tall.length === 1, `it was ${tall.join(', then ')} px tall`);
    clean(seen, 'the deck under it', '.strip', '.shell-light', '.keys-grid');
    await wait(300);
    await tidy(tab, before);
  }),

  'the unlocked panel is off the page before it goes': async (size) => {
    const tab = await open(size, { set: 'locked' });
    await until(tab, 'the lock', `Boolean(document.querySelector('.panel.lock'))`);
    await watch(tab, '.panel.lock');
    await tab.evaluate(`document.getElementById('lock-password').focus()`);
    await tab.send('Input.insertText', { text: 'open sesame' });
    await tab.evaluate(`document.querySelector('.lock-go').click()`);
    await until(tab, 'the deck', `!document.querySelector('.panel.lock')`);
    const last = (await frames(tab)).findLast((f) => f.parts['.panel.lock'])?.parts['.panel.lock'];
    const foot = last.y + last.h / 2;
    same(foot <= 0, `${foot.toFixed(0)} px of it were left at the top`);
  },

  'a cover tapped again before it has left the box stays in it': async (size) => {
    const tab = await withCover(size);
    // The picture is held until the second tap is made, and both are made in the page, a frame or two
    // apart: the page gives up on a picture after 250 ms (PAINT_MS in Tape.tsx), and this script's
    // own waits can run later than that (#504).
    const apart = await tab.evaluate(`(async () => {
      window.__up = 0;
      let paint;
      const held = new Promise((r) => { paint = r; });
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function () { return held.then(() => decode.call(this)); };
      (function read() { if (document.querySelector('.taped[data-lifted]')) window.__up++; requestAnimationFrame(read); })();
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const tap = () => document.querySelector('button.strip-tap').click();
      const first = performance.now();
      tap();
      await frame();
      await frame();
      tap();
      const apart = performance.now() - first;
      paint();
      return apart;
    })()`);
    if (apart > 200)
      throw new TooSlow(`the second tap came ${Math.round(apart)} ms after the first`);
    await wait(700);
    same(!(await tab.evaluate(`document.querySelector('.taped')`)), 'it is still up');
    same(!(await tab.evaluate('window.__up')), 'it flew up all the same');
  },

  'a cover caught on its way up goes home with no tape on it': async (size) => {
    const tab = await withCover(size);
    await tab.evaluate(`(() => {
      window.__tape = 0;
      (function read() {
        const card = document.querySelector('.taped[data-phase="coming-off"]');
        for (const t of card?.querySelectorAll('.tape') ?? []) {
          const s = getComputedStyle(t);
          if (s.visibility === 'visible') window.__tape = Math.max(window.__tape, Number(s.opacity));
        }
        requestAnimationFrame(read);
      })();
    })()`);
    await click(tab, 'button.strip-tap');
    await until(tab, 'it to leave', `Boolean(document.querySelector('.taped[data-lifted]'))`);
    await wait(120);
    await watch(tab, '.taped');
    await click(tab, '.taped');
    await until(tab, 'it to be home', `!document.querySelector('.taped')`);
    const seen = await frames(tab);
    // Once home it is taken away, which is no fault, however many frames go by before this script
    // looks (#486). So the frames end with the last one that has it, and by then it must be home.
    const last = seen.findLastIndex((frame) => frame.parts['.taped']);
    clean(seen.slice(0, last + 1), 'on its way home', '.taped');
    const [from, to] = [seen[0].parts['.taped'], seen[last].parts['.taped']];
    const box = await tab.evaluate(
      `(() => { const r = document.querySelector('.strip-box').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
    );
    const short =
      Math.hypot(to.x - box.x, to.y - box.y) / Math.hypot(from.x - box.x, from.y - box.y);
    same(short < 0.1, `it was taken away with ${(short * 100).toFixed(0)}% of its way still to go`);
    same((await tab.evaluate('window.__tape')) < 0.05, 'tape was seen on it');
  },

  'another station while the cover is up: it falls, and does not land on the dial': async (
    size,
  ) => {
    const tab = await withCover(size);
    await click(tab, 'button.strip-tap');
    await until(
      tab,
      'it to hang',
      `document.querySelector('.taped[data-lifted]')?.getAnimations().length === 0`,
    );
    await wait(500);
    await watch(tab, '.taped');
    await click(tab, (await others(tab))[0]);
    await until(tab, 'it to be down', `!document.querySelector('.taped')`);
    const seen = (await frames(tab)).map((f) => f.parts['.taped']).filter(Boolean);
    const least = Math.min(...seen.map((p) => p.w)) / seen[0].w;
    same(least > 0.95, `it shrank to ${(least * 100).toFixed(0)}%, on its way to the box`);
    same(seen.at(-1).shows < 0.3, 'it was gone before it had faded');
  },

  'the dial keeps its station when the phone is turned, and lets go after a hold': at(
    ({ w }) => w === 427,
    async (size) => {
      const tab = await open(size, { init: `localStorage.setItem('key-size', 'big')` });
      const middle = `(() => {
        const box = document.querySelector('.keys-grid').getBoundingClientRect();
        const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
        const far = (k) => { const r = k.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y); };
        return [...document.querySelectorAll('.stkey')].sort((a, b) => far(a) - far(b))[0].dataset.station;
      })()`;
      await tab.evaluate(
        `document.querySelectorAll('.keys-cell')[8].scrollIntoView({ block: 'center', behavior: 'instant' })`,
      );
      await wait(700);
      const was = await tab.evaluate(middle);
      const turn = (w, h) =>
        tab.send('Emulation.setDeviceMetricsOverride', {
          width: w,
          height: h,
          deviceScaleFactor: 2.25,
          mobile: true,
        });
      await turn(897, 295);
      await wait(700);
      const now = await tab.evaluate(middle);
      same(now === was, `it stood at ${was}, and on its side at ${now}`);
      await turn(size.w, size.h);
      await wait(700);
      same((await tab.evaluate(middle)) === was, 'it lost its place on the way back');

      const f = finger(tab);
      const key = await spot(tab, `.stkey[data-station="${was}"]`);
      await f.down(...key);
      await until(tab, 'the list', `location.hash.startsWith('#/last10')`);
      for (let i = 1; i < 12; i++) await f.move(key[0], key[1] - i * 20);
      await f.up(key[0], key[1] - 240);
      await wait(500);
      same((await tab.evaluate(middle)) === was, 'the finger that held the key turned the dial');
    },
  ),

  'a new song slides the list down': async (size) => {
    const tab = await open(size, { init: NEWEST });
    await click(tab, '.bk-last10');
    await settled(tab);
    await until(tab, 'the songs', `document.querySelectorAll('.last10-list > li').length > 5`);
    await wait(700);
    await tab.evaluate(`document.querySelectorAll('.last10-row')[1].dataset.probe = 'second'`);
    await watch(tab, '[data-probe]');
    await tab.evaluate(
      `window.__new = true; document.dispatchEvent(new Event('visibilitychange'))`,
    );
    await until(
      tab,
      'the new song',
      `document.querySelector('.last10-list').textContent.includes('The very newest')`,
    );
    await wait(500);
    const seen = await frames(tab);
    const went = seen.at(-1).parts['[data-probe]'].y - seen[0].parts['[data-probe]'].y;
    same(went > 40, `the list went down by ${went} px, so this says nothing`);
    clean(seen, 'the second song', '[data-probe]');
  },

  'turned with the list open, the next song still slides it from where it lies': at(
    upright,
    async (size) => {
      const tab = await open(size, { init: NEWEST });
      await click(tab, '.bk-last10');
      await settled(tab);
      await until(tab, 'the songs', `document.querySelectorAll('.last10-list > li').length > 5`);
      const at = `[...document.querySelectorAll('.last10-list > li')].at(-1).offsetTop`;
      const narrow = await tab.evaluate(at);
      // Larger letters stand for any reason that the lines lie elsewhere than when they were drawn.
      await tab.evaluate(`document.querySelector('.last10-list').style.fontSize = '2em';
        for (const el of document.querySelectorAll('.last10-row')) el.style.paddingBlock = '20px'`);
      await wait(700);
      const wide = await tab.evaluate(at);
      same(Math.abs(wide - narrow) > 60, 'the lines did not move, so this says nothing');
      await tab.evaluate(`document.querySelectorAll('.last10-row')[4].dataset.probe = 'fifth'`);
      await watch(tab, '[data-probe]');
      await tab.evaluate(
        `window.__new = true; document.dispatchEvent(new Event('visibilitychange'))`,
      );
      await until(
        tab,
        'the new song',
        `document.querySelector('.last10-list').textContent.includes('The very newest')`,
      );
      await wait(500);
      clean(await frames(tab), 'the fifth song', '[data-probe]');
    },
  ),

  // #471: the old side turns away and the new one turns in. One paper is seen on every frame, and it
  // is never suddenly another width: turned back in the middle too.
  'Last 10 turns over whole, both ways and back from the middle': async (size) => {
    const tab = await open(size, { hash: '#/last10/2' });
    await until(tab, 'the line to turn by', `Boolean(document.querySelector('.last10-choose'))`);
    await settled(tab);
    await wait(700);
    const [PAPER, PICTURE] = ['.sheet:not(.last10-leaf)', '.last10-leaf'];
    const [on, back] = ['button.last10-choose', '.last10-about-foot button'];
    const turn = async (where, ...taps) => {
      await watch(tab, PAPER, PICTURE);
      for (const [selector, after] of taps) {
        await click(tab, selector);
        await wait(after);
      }
      const seen = await frames(tab);
      const full = seen[0].parts[PAPER].w;
      let [was, then, least] = [full, seen[0].t, full];
      for (const frame of seen) {
        const up = [PAPER, PICTURE].map((p) => frame.parts[p]).filter((p) => p && p.shows > 0.9);
        const when = `${where}, ${Math.round(frame.t - seen[0].t)} ms in`;
        same(up.length === 1, `${when}: ${up.length} papers to be seen`);
        const [{ w }] = up;
        const far = Math.abs(w - was) / Math.max(1, (frame.t - then) / 16.7);
        same(far < full * 0.4, `${when}: from ${was.toFixed(0)} to ${w.toFixed(0)} px wide`);
        [was, then, least] = [w, frame.t, Math.min(least, w)];
      }
      same(Math.abs(was - full) < 1, `${where}: it ended ${was.toFixed(0)} px wide, not ${full}`);
      same(!(await tab.evaluate(`document.querySelector('${PICTURE}')`)), `${where}: left a copy`);
      return least / full;
    };
    for (const [where, selector] of [
      ['to the story', on],
      ['to the songs', back],
    ]) {
      const least = await turn(where, [selector, 600]);
      same(
        least < 0.5,
        `${where}: it turned no further than ${(least * 100).toFixed(0)}% of itself`,
      );
    }
    await turn('back in the first half', [on, 90], [back, 600]);
    await turn('back in the second half', [on, 230], [back, 600]);
  },

  'on a wide window two papers keep to the column, and the open list lets go of its key': at(
    ({ desktop }) => desktop,
    async (size) => {
      const tab = await open(size);
      const [a, b] = await others(tab);
      const f = finger(tab);
      const hold = async (key) => {
        await f.down(...(await spot(tab, key)));
        await wait(620);
        await f.up(...(await spot(tab, key)));
      };
      await hold(a);
      await settled(tab);
      await hold(a);
      await wait(600);
      const out = `[...document.querySelectorAll('.slip-layer')].filter((el) => !el.hidden).length`;
      same(!(await tab.evaluate(out)), 'a second slip hung in the key of the open list');
      const column = await tab.evaluate(
        `document.querySelector('.sheet-window').getBoundingClientRect().left`,
      );
      await tab.evaluate(`window.__lefts = []; (function read() {
        for (const el of document.querySelectorAll('.sheet-window')) window.__lefts.push(el.getBoundingClientRect().left);
        requestAnimationFrame(read);
      })()`);
      await click(tab, '.sheet-close');
      await wait(60);
      await hold(b);
      await settled(tab);
      const lefts = await tab.evaluate('[...new Set(window.__lefts.map(Math.round))]');
      same(
        lefts.length === 1 && Math.abs(lefts[0] - column) < 2,
        `papers lay at ${lefts}, and the column is at ${column}`,
      );
    },
  ),

  'a cover sent back while it rises turns round, and the note waits for its face': async (size) => {
    const tab = await saver(size, { init: `${SPEAKER};${SOON}` }, withCover);
    await until(
      tab,
      'the cover to rise',
      `Boolean(document.querySelector('.saver-orbit[data-way="up"]'))`,
      15_000,
    );
    await wait(1500);
    await watch(tab, '.saver-sleeve');
    await tab.evaluate(`(() => {
      window.__early = 0;
      // Held in the middle of its turn (one in 12 s), so that only its waiting can keep it away.
      const [song] = document.querySelector('.saver-note').getAnimations();
      song.pause();
      song.currentTime = 1000;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      (function read() {
        const face = document.querySelector('.saver-spot[data-state="playing"]');
        const scale = Number(getComputedStyle(face).scale === 'none' ? 1 : getComputedStyle(face).scale.split(' ')[0]);
        const note = getComputedStyle(document.querySelector('.saver-note'));
        if (scale < 0.5 && note.visibility === 'visible') window.__early = Math.max(window.__early, Number(note.opacity));
        requestAnimationFrame(read);
      })();
    })()`);
    await wait(1500);
    clean(await frames(tab), 'the cover', '.saver-sleeve');
    same(!(await tab.evaluate('window.__early')), 'a note sang before its face was back');
    await until(
      tab,
      'the note to be back',
      `(() => { const n = getComputedStyle(document.querySelector('.saver-note')); return n.visibility === 'visible' && Number(n.opacity) > 0.2; })()`,
    );
  },

  'at night a cover sent back takes the shadow of the moon along': async (size) => {
    const tab = await saver(size, { init: `${SPEAKER};${SOON};${NIGHT}` }, withCover);
    await until(
      tab,
      'the cover to rise',
      `Boolean(document.querySelector('.saver-orbit[data-way="up"]'))`,
      15_000,
    );
    await wait(1200);
    await watch(tab, '.saver-moon', '.saver-sleeve');
    await tab.evaluate(
      `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))`,
    );
    await wait(1500);
    const seen = await frames(tab);
    same(seen[0].parts['.saver-moon']?.shows > 0.5, 'no moon was out, so this says nothing');
    // The two fade out together at the end. A look that comes late there would read the moon as gone
    // in one frame, so it is judged for as long as its cover is plainly there.
    const last = seen.findLastIndex((frame) => frame.parts['.saver-sleeve']?.shows > THERE);
    same(last > 0, 'no cover was out, so this says nothing');
    clean(seen.slice(0, last + 1), 'the moon', '.saver-moon');
  },

  "another station's new song leaves the ticker where it is": async (size) => {
    const tab = await saver(size, {
      init: `${SPEAKER};(() => {
        const real = window.fetch;
        window.fetch = async (url, options) => {
          const answer = await real(url, options);
          if (!window.__longer || !/\\/api\\/now/.test(String(url))) return answer;
          const said = await answer.json();
          for (const st of said.stations) if (String(st.slot) === window.__longer) st.title = 'A very much longer name for a song than it had before';
          return new Response(JSON.stringify(said), { status: 200, headers: { 'Content-Type': 'application/json' } });
        };
      })()`,
    });
    // Half way round, with a station that has gone by to change.
    await tab.evaluate(`(() => {
      const crawl = document.querySelector('.saver-run').getAnimations()[0];
      crawl.currentTime = crawl.effect.getComputedTiming().duration / 2;
      const view = document.querySelector('.saver-crawl').getBoundingClientRect();
      const seen = [...document.querySelectorAll('.saver-run [data-also]')].filter((el) => el.getBoundingClientRect().right > view.left + 20);
      seen[0].dataset.probe = 'here';
    })()`);
    await watch(tab, '[data-probe]');
    await tab.evaluate(`(() => {
      window.__longer = document.querySelector('.saver-run [data-also]').dataset.also;
      document.dispatchEvent(new Event('visibilitychange'));
    })()`);
    await until(
      tab,
      'the new song',
      `document.querySelector('.saver-run').textContent.includes('very much longer')`,
    );
    await wait(200);
    clean(await frames(tab), 'the words', '[data-probe]');
  },

  'turning the phone leaves the screensaver as it is': at(
    ({ w }) => w === 427,
    async (size) => {
      const tab = await saver(size);
      await tab.evaluate(`document.querySelector('.saver').dataset.same = 'yes'`);
      await tab.send('Emulation.setDeviceMetricsOverride', {
        width: 897,
        height: 295,
        deviceScaleFactor: 2.25,
        mobile: true,
      });
      await until(
        tab,
        'the wide layout',
        `document.querySelector('.shell').dataset.wide === 'true'`,
      );
      await wait(200);
      same(
        await tab.evaluate(`document.querySelector('.saver')?.dataset.same === 'yes'`),
        'it was built anew',
      );
    },
  ),

  'another station on the screensaver: the sun goes before it moves, and the weather stays': async (
    size,
  ) => {
    const tab = await saver(size);
    await tab.evaluate(`document.querySelector('.saver-weather').dataset.same = 'yes'`);
    await watch(tab, '.saver-sun');
    await tab.evaluate(`window.__least = 100; (function read() {
      const line = document.querySelector('.saver-route[data-state="tuning"] .saver-route-casing');
      if (line) window.__least = Math.min(window.__least, Math.abs(parseFloat(getComputedStyle(line).strokeDashoffset)));
      requestAnimationFrame(read);
    })()`);
    // The furthest one: its sun is plainly somewhere else.
    await tab.evaluate(`(() => {
      const x = (el) => el.getBoundingClientRect().x;
      const on = document.querySelector('[data-face][data-state="playing"]');
      const far = [...document.querySelectorAll('[data-face]:not([aria-disabled])')].sort((a, b) => Math.abs(x(b) - x(on)) - Math.abs(x(a) - x(on)))[0];
      const r = far.getBoundingClientRect();
      far.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    })()`);
    await until(tab, 'it to tune', `document.querySelector('.saver').dataset.state === 'tuning'`);
    same(
      await tab.evaluate(`document.querySelector('.saver-weather')?.dataset.same === 'yes'`),
      'the weather went',
    );
    await until(tab, 'the station', `document.querySelector('.saver').dataset.state === 'playing'`);
    await wait(300);
    const seen = await frames(tab);
    const [from, to] = [seen[0], seen.at(-1)].map((f) => f.parts['.saver-sun']);
    same(
      Math.hypot(from.x - to.x, from.y - to.y) > 20,
      'the sun did not move, so this says nothing',
    );
    clean(seen, 'the sun', '.saver-sun');
    const least = await tab.evaluate('window.__least');
    same(least < 3, `the route had ${least.toFixed(0)}% to go when the station came`);
  },

  'when the station stops, the sun goes out where it had turned to': async (size) => {
    const tab = await saver(size);
    await tab.evaluate(`(() => {
      const sun = document.querySelector('.saver-sun');
      sun.getAnimations().find((a) => a.animationName === 'saver-spin').currentTime = 150_000; // a quarter round
      window.__sun = [];
      (function read() {
        const { opacity, rotate } = getComputedStyle(sun);
        window.__sun.push([Number(opacity), Number.parseFloat(rotate) || 0]);
        requestAnimationFrame(read);
      })();
    })()`);
    await wait(100);
    await tab.evaluate(`document.querySelector('.corner-stop .bk-stop').click()`);
    await until(tab, 'it to stop', `document.querySelector('.saver').dataset.state === 'stopped'`);
    await wait(600);
    const sun = await tab.evaluate('window.__sun');
    same(Math.min(...sun.map(([o]) => o)) < 0.1, 'the sun did not go, so this says nothing');
    const leap = sun.find(([o, r], i) => i && o > 0.08 && Math.abs(r - sun[i - 1][1]) > 5);
    same(!leap, `it turned to ${leap?.[1]} degrees in one frame, and ${leap?.[0]} of it showed`);
  },

  // Miles, 26 Dec 2026: "Duck and pop up".
  'the little figure ducks for the paper of a held key and comes up where it was': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      const press = finger(tab);
      const [key] = await others(tab);
      const spotOf = await spot(tab, key);
      await tab.evaluate('window.__gang = []');
      await press.down(...spotOf);
      await wait(380); // held, and well short of what opens the list
      await press.move(spotOf[0], spotOf[1] + 2);
      await tab.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      const down = (await tab.evaluate('window.__gang.splice(0)')).map(([one]) => one);
      const start = down.findIndex((one) => one.shows < 0.9);
      const out = down.findIndex((one, i) => i >= start && one.shows < 0.05);
      same(start >= 0 && out >= 0, 'it was not out of sight when the paper was well out');
      const took = down[out].t - down[start].t;
      same(took <= 150, `it took ${Math.round(took)} ms`);
      same(
        down.slice(start, out).some((one) => one.shows > 0.1),
        'it was gone in one frame',
      );
      await wait(1500);
      const up = (await tab.evaluate('window.__gang')).map(([one]) => one);
      const back = up.find((one) => one?.shows > 0.5);
      same(back, 'it did not come back');
      const was = down.at(-1);
      const far = Math.hypot(back.x - was.x, back.y - was.y);
      same(far < 60, `it came up ${Math.round(far)} px from where it ducked`);
    },
  ),

  // Chrome cuts too low while an animation of the clip runs: it slid down over the station's name.
  'the little figure comes up from behind its key, and nothing of it lies over the key': at(
    upright,
    async (size) => {
      const tab = await withFigure(
        size,
        `(() => {
        window.__pop = [];
        (function read() {
          const el = document.querySelector('.fig');
          if (el) {
            const feet = el.querySelector('.fig-body').getBoundingClientRect().bottom - el.getBoundingClientRect().top;
            const clips = el.getAnimations({ subtree: true }).some((a) => a.effect.getKeyframes().some((k) => k.clipPath));
            window.__pop.push({ feet, cut: el.style.clipPath !== '', clips });
          }
          requestAnimationFrame(read);
        })();
      })()`,
      );
      const seen = await tab.evaluate('window.__pop');
      same(
        seen.some((f) => f.feet > 15),
        'it was not seen on its way up, so this says nothing',
      );
      same(!seen.some((f) => f.clips), 'its clip is animated');
      const bare = seen.find((f) => f.feet > 8 && !f.cut);
      same(!bare, `its feet were ${bare?.feet.toFixed(0)} px over the key, in plain sight`);
    },
  ),

  'the shadow of a little figure lies on a ledge, also while it jumps': at(
    upright,
    async (size) => {
      const tab = await withFigure(
        size,
        `(() => {
      window.__shade = [];
      const ledges = () => [...document.querySelectorAll('.stkey, .strip')].map((el) => el.getBoundingClientRect());
      (function read() {
        const el = document.querySelector('.fig');
        const shadow = el?.querySelector('.fig-shadow');
        if (shadow) {
          const r = shadow.getBoundingClientRect();
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
          const on = ledges().filter((l) => x > l.left - 2 && x < l.right + 2).map((l) => Math.abs(y - l.top - 6));
          const high = r.y - el.querySelector('.fig-body').getBoundingClientRect().bottom;
          window.__shade.push({ dark: Number(getComputedStyle(shadow).opacity), off: Math.min(...on, 999), high });
        }
        requestAnimationFrame(read);
      })();
    })()`,
      );
      await until(tab, 'its jump', `window.__shade.some((f) => f.high > 8)`, 15000);
      await wait(600);
      const seen = (await tab.evaluate('window.__shade')).filter((f) => f.dark > 0.05);
      const off = Math.max(...seen.map((f) => f.off));
      same(off < 4, `it was ${off.toFixed(0)} px off every ledge`);
      const above = seen.filter((f) => f.high > 12);
      same(
        above.length && above.every((f) => f.dark < 0.95),
        'it was as dark under a jump as at rest',
      );
    },
  ),

  'a tap on a key sends no little figure away, and it goes down and up with it': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      const press = finger(tab);
      let stood = 0;
      for (let tap = 0; tap < 4; tap++) {
        // A key with somebody on it goes down, or the one that played comes up.
        const key = await tab.evaluate(`(() => {
        const figs = window.__where();
        const on = (k) => { const r = k.getBoundingClientRect(); return figs.some((f) => f.shows && f.x > r.left && f.x < r.right && Math.abs(f.y - r.top) < 8); };
        const all = [...document.querySelectorAll('.stkey')];
        const free = all.filter((k) => k.dataset.playing !== 'true');
        window.__stood = all.some((k) => k.dataset.playing === 'true' && on(k)) || free.some(on);
        return '.stkey[data-station="' + (free.find(on) ?? free[0]).dataset.station + '"]';
      })()`);
        if (await tab.evaluate('window.__stood')) stood++;
        const spotOf = await spot(tab, key);
        await tab.evaluate('window.__gang = []');
        await press.down(...spotOf);
        await wait(tap % 2 ? 110 : 60); // a quick tap, and a slow one
        await press.up(...spotOf);
        await wait(1400);
        const seen = await tab.evaluate('window.__gang');
        const least = Math.min(...seen.map((f) => f.filter((one) => one.shows > 0.9).length));
        same(least === 1, 'it was gone');
        const step = (i, n) => {
          const [a, b] = [seen[i - 1]?.[n], seen[i]?.[n]];
          return a && b && a.shows > 0.1 && b.shows > 0.1 ? Math.abs(a.y - b.y) : 0;
        };
        // The key itself drops 5 px in a frame, and takes whoever stands on it along.
        const floor = (i, n) =>
          Math.max(
            ...[i - 1, i, i + 1].map((f) => {
              const [a, b] = [seen[f - 1]?.[n]?.floor, seen[f]?.[n]?.floor];
              return a != null && b != null ? Math.abs(a - b) : 0;
            }),
          );
        for (let n = 0; n < seen[0].length; n++)
          for (let i = 2; i < seen.length - 1; i++) {
            const far = step(i, n);
            same(
              far < 4 ||
                far < 1 + floor(i, n) ||
                far < 3 * Math.max(step(i - 1, n), step(i + 1, n)),
              `one snapped ${far.toFixed(0)} px up or down, ${Math.round(seen[i][n].t - seen[0][n].t)} ms in`,
            );
          }
      }
      same(stood, 'nobody stood on a key that moved, so this says nothing');
    },
  ),

  'the little figure goes at Stop, and leaves nothing in the list of keys': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      await tab.evaluate('window.__gang = []');
      await click(tab, '.bk-stop');
      await until(tab, 'it to go', `!document.querySelector('.fig')`, 1500);
      const seen = (await tab.evaluate('window.__gang')).map(([one]) => one);
      same(seen.at(-1).shows < 0.5, 'it was gone in one frame');
      same(
        !(await tab.evaluate(`document.querySelector('.figures-tray')`)),
        'its layer is still there',
      );
    },
  ),

  // Miles, 26 Dec 2026: "npc characters that live in the website".
  'the keys scroll under a finger, and the little figure rides along on its own': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      const press = finger(tab);
      const spotOf = await spot(tab, (await others(tab))[4]);
      // Of each: how far over its key its feet are, on every frame, for as long as it is on that key.
      await tab.evaluate(`(() => {
        window.__ride = [];
        const keys = [...document.querySelectorAll('.stkey')];
        const tray = document.querySelector('.keys-grid').getBoundingClientRect();
        (function read() {
          const figs = [...document.querySelectorAll('.fig')].map((el) => {
            const at = el.getBoundingClientRect();
            const seen = getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).opacity !== '0';
            const cut = getComputedStyle(el).clipPath !== 'none';
            const key = keys.findIndex((k) => { const r = k.getBoundingClientRect(); return at.x > r.left && at.x < r.right && Math.abs(at.y - r.top - 5) < 20; });
            const over = key < 0 ? 0 : at.y - keys[key].getBoundingClientRect().top;
            // One caught in a jump comes down first.
            const lands = el.getAnimations().length > 0 || !el.closest('.figures-tray');
            return { pose: el.dataset.pose, y: at.y, seen: seen && !cut, inside: at.y > tray.top + 10 && at.y < tray.bottom, key, over, lands };
          });
          window.__ride.push({ top: document.querySelector('.keys-grid').scrollTop, figs });
          requestAnimationFrame(read);
        })();
      })()`);
      const before = (await tab.evaluate('window.__ride')).at(-1).figs.filter((f) => f.seen).length;
      await press.down(...spotOf);
      for (let i = 1; i <= 14; i++) {
        await press.move(spotOf[0], spotOf[1] - i * 7);
        await wait(16);
      }
      await press.up(...spotOf);
      await wait(120);
      const ride = await tab.evaluate('window.__ride');
      const [from, to] = [ride[0].top, ride.at(-1).top];
      same(to - from > 50, `the keys scrolled ${to - from} px, so this says nothing`);
      const least = Math.min(...ride.map((f) => f.figs.filter((one) => one.seen).length));
      same(
        before === 1 && least === 1,
        `${before} was there, and ${least} while the keys scrolled`,
      );
      const moving = ride.filter((f, i) => i && f.top !== ride[i - 1].top);
      const on = moving.flatMap((f) => f.figs.filter((one) => one.key >= 0 && !one.lands));
      same(on.length > 10, 'nobody stood on a key, so this says nothing');
      const off = Math.max(...on.map((one) => Math.abs(one.over - 5)));
      same(off < 3, `one was ${off.toFixed(1)} px off its key`);
    },
  ),

  'carried out of sight, the little figure comes up on a key that shows': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      await tab.evaluate(
        `document.querySelector('.keys-grid').scrollTo({ top: 9999, behavior: 'smooth' })`,
      );
      // From the moment the keys stand still.
      await tab.evaluate(`(async () => {
        const grid = document.querySelector('.keys-grid');
        for (let was = -1, same = 0; same < 4; was = grid.scrollTop) {
          await new Promise(requestAnimationFrame);
          same = grid.scrollTop === was && was > 0 ? same + 1 : 0;
        }
        window.__gang = [];
      })()`);
      await until(
        tab,
        'it to be back',
        `(() => {
        const tray = document.querySelector('.keys-grid').getBoundingClientRect();
        return window.__where().filter((one) => one.shows > 0.9 && one.y > tray.top + 20).length === 1;
      })()`,
        2500,
      );
      await wait(300);
      const all = await tab.evaluate('window.__gang');
      const box = await tab.evaluate(
        `(() => { const r = document.querySelector('.keys-grid').getBoundingClientRect(); return { top: r.top, foot: r.bottom }; })()`,
      );
      // Nobody is there from one frame to the next.
      for (let n = 0; n < all[0].length; n++)
        for (let i = 1; i < all.length; i++) {
          const [a, b] = [all[i - 1][n], all[i][n]];
          if (!a || !b || b.y < box.top || b.y > box.foot) continue;
          const far = Math.hypot(a.x - b.x, a.y - b.y);
          same(
            !(far > 60 && b.shows > 0.6),
            `one was there in one frame, ${Math.round(far)} px on`,
          );
        }
    },
  ),

  'the little figure, called off in the air, comes down and jumps nowhere': at(
    upright,
    async (size) => {
      const tab = await withFigure(size);
      // Caught well away from where it left.
      await tab.evaluate(`window.__caught = new Promise((done) => {
      (function look() {
        for (const el of document.querySelectorAll('.fig')) {
          const jump = el.getAnimations().find((a) => a.effect.getKeyframes().length > 3);
          const part = jump?.effect.getComputedTiming().progress;
          const home = new DOMMatrix(el.style.transform);
          const now = new DOMMatrix(getComputedStyle(el).transform);
          if (part < 0.8 && Math.hypot(now.e - home.e, now.f - home.f) > 22) {
            window.__gang = [window.__where()];
            el.querySelector('.fig-hit').dispatchEvent(new Event('pointerdown'));
            return done(true);
          }
        }
        requestAnimationFrame(look);
      })();
      setTimeout(() => done(false), 25000);
    })`);
      same(await tab.evaluate('window.__caught'), 'it did not jump in 25 seconds');
      await wait(450);
      const seen = await tab.evaluate('window.__gang');
      for (let n = 0; n < seen[0].length; n++) {
        for (let i = 1; i < seen.length; i++) {
          const [a, b] = [seen[i - 1][n], seen[i][n]];
          if (!a || !b || a.shows < 0.1 || b.shows < 0.1) continue;
          const far = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, (b.t - a.t) / 16.7);
          same(far < 34, `one was ${Math.round(far)} px further on the next frame`);
        }
      }
    },
  ),

  // #275: a face that changes places goes there from where it was, and none is gone in one frame.
  'round the back, a face that comes to the middle jumps nowhere, nor do the two it sends aside':
    async (size) => {
      const tab = await open(size);
      await tab.evaluate(`location.hash = '#/knobs'`);
      await until(tab, 'the faces', `document.querySelectorAll('.knobs-face').length === 3`);
      await wait(900);
      const faces = await tab.evaluate(
        `[...document.querySelectorAll('.knobs-face')].map((f) => '.knobs-face[aria-label="' + f.getAttribute('aria-label') + '"]')`,
      );
      // The one on the right comes to the middle, so all three change places.
      const right = await tab.evaluate(
        `document.querySelector('.knobs-face[data-spot="right"]').getAttribute('aria-label')`,
      );
      await watch(tab, ...faces);
      await click(tab, `.knobs-face[aria-label="${right}"]`);
      await wait(450);
      clean(await frames(tab), 'a face to the middle', ...faces);
    },

  // #572: the paper comes out from under its row and goes back twice as fast, and turns round half way.
  'a story comes out from under its station, turns round, and is folded from the middle': async (
    size,
  ) => {
    const tab = await open(size);
    await tab.evaluate(`location.hash = '#/stations'`);
    await until(tab, 'the wall', `document.querySelectorAll('.stations-row').length > 9`);
    await wait(700);
    const before = await strewn(tab);
    const row = '.stations-row:first-child';
    const [name, head, city] = [
      `${row} button[aria-expanded]`,
      `${row} .stations-head`,
      `${row} .stations-city`,
    ];
    // At its place at the top, so that nothing has to be brought into view.
    await tab.evaluate(`document.querySelector('${row}').scrollIntoView({ behavior: 'instant' })`);
    await tab.evaluate(
      `document.querySelector('${name}').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`,
    );
    await until(tab, 'the story', `Boolean(document.querySelector('${row} .stations-paper'))`);
    const tall = () => tab.evaluate(`document.querySelector('${row} .stations-fold').offsetHeight`);
    await watch(tab, head, city);
    await click(tab, name);
    await wait(90);
    const half = await tall();
    await click(tab, name);
    await wait(30);
    await click(tab, name);
    await wait(900);
    const whole = await tall();
    same(half > 0 && half < whole, `the paper was ${half} px of ${whole} at 90 ms`);
    clean(await frames(tab), 'out, back and out', head, city);

    // Read to the middle: the words in view stay where they are while the paper goes.
    await tab.evaluate(
      `document.querySelector('.screen-body').scrollBy({ top: 500, behavior: 'instant' })`,
    );
    await wait(60);
    const line = `${row} .stations-paper section:nth-of-type(4)`;
    await watch(tab, line);
    await click(tab, name);
    await wait(500);
    const seen = (await frames(tab)).map((f) => f.parts[line]).filter((p) => p?.shows);
    const far = Math.max(...seen.map((p) => Math.abs(p.y - seen[0].y)));
    same(far < 1.5, `the words being read moved ${far.toFixed(1)} px as the paper went`);
    same((await tall()) === 0, 'the paper is still out');
    await tidy(tab, before);
  },

  // #572: the rows go to their new places from where they are, and turn round half way.
  'the stations are sorted by mood, turned round, and a story stays out': async (size) => {
    const tab = await open(size);
    await tab.evaluate(`location.hash = '#/stations'`);
    await until(tab, 'the wall', `document.querySelectorAll('.stations-row').length > 9`);
    await wait(700);
    // The second row, found again by what its key is called: its place changes.
    await tab.evaluate(`document.querySelectorAll('.stations-row')[1].dataset.one = ''`);
    const row = '.stations-row[data-one]';
    await click(tab, `${row} button[aria-expanded]`);
    await until(tab, 'the story', `Boolean(document.querySelector('${row}[data-out]'))`);
    await tab.evaluate(
      `document.querySelector('.stations-sort').scrollIntoView({ behavior: 'instant' })`,
    );
    await wait(300);
    const before = await strewn(tab);
    const tall = () => tab.evaluate(`document.querySelector('${row} .stations-fold').offsetHeight`);
    const whole = await tall();
    const parts = [`${row} .stations-key`, `${row} .stations-city`];
    await watch(tab, ...parts);
    await click(tab, '.stations-sort');
    await wait(120);
    same((await tall()) === whole, 'the story went back when the wall was sorted');
    await click(tab, '.stations-sort');
    await wait(500);
    clean(await frames(tab), 'sorted and back', ...parts);
    same(
      (await tab.evaluate(`document.querySelectorAll('.stations-mood').length`)) === 0,
      'the head of a group was left behind',
    );
    await tidy(tab, before);
  },

  // Who is nearest changes with a turn: the ones who stay out must still go there, not pop up again.
  'round the back, a turn of a knob that ranks the faces anew jumps none that stays': async (
    size,
  ) => {
    const tab = await open(size);
    await tab.evaluate(`location.hash = '#/knobs'`);
    await until(tab, 'the faces', `document.querySelectorAll('.knobs-face').length === 3`);
    await wait(900);
    const out = () =>
      tab.evaluate(
        `[...document.querySelectorAll('.knobs-face:not(.knobs-gone)')].map((f) => ({ part: '.knobs-face[aria-label="' + f.getAttribute('aria-label') + '"]', spot: f.dataset.spot }))`,
      );
    let changed = 0;
    for (let turn = 0; turn < 20 && changed < 3; turn++) {
      const before = await out();
      await watch(tab, ...before.map((f) => f.part));
      await tab.evaluate(
        `document.querySelectorAll('.knob-slider')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`,
      );
      await wait(450);
      const after = await out();
      const stayed = before.filter((f) => after.some((a) => a.part === f.part));
      changed += stayed.filter((f) => after.find((a) => a.part === f.part).spot !== f.spot).length;
      clean(await frames(tab), `turn ${turn + 1}`, ...stayed.map((f) => f.part));
    }
    same(changed >= 3, `only ${changed} faces changed places in 20 turns`);
  },

  // Miles, 26 Dec 2026: "Fold back, fast".
  'a screen folds back over a deck that is in use already': async (size) => {
    const tab = await open(size);
    const before = await strewn(tab);
    for (const name of ['more', 'guide', 'map', 'status', 'screensaver', 'knobs', 'stations']) {
      await tab.evaluate(`location.hash = '#/${name}'`);
      await until(tab, name, `Boolean(document.querySelector('.screen'))`);
      await wait(700);
      const part = name === 'screensaver' ? '.saver' : '.screen';
      await watch(tab, part, '.light', '.keys-grid');
      const quick = await tab.evaluate(`new Promise((done) => {
        location.hash = '#/';
        const from = performance.now();
        const look = () => {
          const deck = document.querySelector('.shell-deck-col');
          const key = document.querySelector('.stkey').getBoundingClientRect();
          const hit = document.elementFromPoint(key.x + key.width / 2, key.y + key.height / 2);
          if (location.hash === '#/' && !deck.inert && hit?.closest('.stkey')) done(performance.now() - from);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      })`);
      await wait(450);
      const seen = await frames(tab);
      clean(seen, `back from ${name}`, part, '.light', '.keys-grid');
      const first = seen.findIndex((f) => !f.parts[part]);
      same(first > 0, `${name} is still there`);
      same(quick < 100, `the deck could be used only after ${quick.toFixed(0)} ms`);
      await tidy(tab, before);
    }
  },

  'back in the middle of opening turns it round, and so does opening it again': async (size) => {
    const tab = await open(size);
    const before = await strewn(tab);
    await tab.evaluate(`window.__cut = []; (function read() {
      const el = document.querySelector('.screen');
      const at = el && getComputedStyle(el).clipPath.match(/inset\\(([\\d.]+)% [\\d.]+% ([\\d.]+)%/);
      window.__cut.push([performance.now(), el ? (at ? Number(at[2]) : 0) : 100]);
      requestAnimationFrame(read);
    })()`);
    await tab.evaluate(`location.hash = '#/more'`);
    await wait(150);
    await tab.evaluate(`location.hash = '#/'`);
    await wait(90);
    await tab.evaluate(`location.hash = '#/more'`);
    await wait(700);
    const all = await tab.evaluate('window.__cut');
    const cut = all.slice(all.findIndex(([, c]) => c < 100));
    same(
      cut.every(([, c]) => c < 100),
      'the screen was gone in between',
    );
    const steps = cut
      .slice(1)
      .map(([t, c], i) => Math.abs(c - cut[i][1]) / Math.max(1, (t - cut[i][0]) / 16.7));
    same(
      Math.max(...steps) < 14,
      `its foot went ${Math.max(...steps).toFixed(0)}% of its height in one frame`,
    );
    await wait(200);
    await tab.evaluate(`location.hash = '#/'`);
    await wait(500);
    await tidy(tab, before);
  },

  'a screen keeps the words of its heading while it folds': async (size) => {
    const tab = await open(size);
    await tab.evaluate(`location.hash = '#/saved'`);
    const words = `document.querySelector('.screen .screen-aside')?.textContent`;
    await until(tab, 'the count', `Boolean(${words})`);
    await wait(500);
    const before = await tab.evaluate(words);
    await tab.evaluate(`window.__words = []; (function read() {
      const left = document.querySelector('.shell-left .screen-aside');
      if (left) window.__words.push(left.textContent);
      requestAnimationFrame(read);
    })(); location.hash = '#/'`);
    await wait(500);
    const seen = await tab.evaluate('window.__words');
    same(seen.length > 3, `only ${seen.length} frames of the fold were seen`);
    const odd = seen.filter((w) => w !== before);
    same(!odd.length, `"${before}" read "${odd[0]}" on ${odd.length} of ${seen.length} frames`);
  },

  'from More to the map the deck does not flash between': at(upright, async (size) => {
    const tab = await open(size);
    await tab.evaluate(`location.hash = '#/more'`);
    await wait(700);
    await tab.evaluate(`window.__bare = 0; (function read() {
      const whole = [...document.querySelectorAll('.screen')].some((el) => {
        const cut = getComputedStyle(el).clipPath;
        return cut === 'none' || /^inset\\(0%?( 0%| 0px)* ?/.test(cut);
      });
      if (!whole) window.__bare++;
      requestAnimationFrame(read);
    })()`);
    await tab.evaluate(`location.hash = '#/map'`);
    await wait(800);
    const bare = await tab.evaluate('window.__bare');
    same(!bare, `the deck was seen for ${bare} frames`);
    same(
      await tab.evaluate(`document.querySelectorAll('.screen').length === 1`),
      'More is still there',
    );
  }),

  'under "reduce motion" a screen is there or gone, and nothing is laid over the page': at(
    ({ w }) => w === 390 || w === 1180,
    async (size) => {
      const tab = await open(size, { calm: true });
      const before = await strewn(tab);
      for (const to of ['#/more', '#/map', '#/more', '#/']) {
        await tab.evaluate(`location.hash = '${to}'`);
        await wait(60);
        same(
          !(await tab.evaluate(`document.querySelector('.shell-left')`)),
          `a fold, going to ${to}`,
        );
      }
      await tidy(tab, before);
    },
  ),

  'a toast takes new words in place, and leaves': async (size) => {
    const tab = await open(size, { prefix: 'slow' });
    const keys = await others(tab);
    await click(tab, keys[0]);
    await wait(100);
    await watch(tab, '.toast');
    await click(tab, keys[1]);
    await wait(500);
    await click(tab, keys[2]);
    await until(tab, 'it to go', `!document.querySelector('.toast')`);
    const seen = await frames(tab);
    clean(seen, 'the toast', '.toast');
  },

  'the signal paper comes out of its slot and goes back': async (size) => {
    const tab = await onAir(size);
    const before = await strewn(tab);
    await tab.evaluate(`window.__paper = []; (function read() {
      const el = document.querySelector('.player-gone');
      window.__paper.push(el ? Number.parseFloat(getComputedStyle(el).translate.split(' ')[1]) || 0 : 100);
      requestAnimationFrame(read);
    })()`);
    await tab.evaluate(
      `Object.defineProperty(navigator, 'onLine', { value: false }); window.__audio.say('error')`,
    );
    await until(tab, 'the paper', `Boolean(document.querySelector('.player-gone'))`);
    await wait(500);
    await tab.evaluate(`window.__audio.say('playing')`);
    await wait(400);
    const paper = await tab.evaluate('window.__paper');
    const steps = paper.slice(1).map((p, i) => Math.abs(p - paper[i]));
    same(Math.min(...paper) === 0, 'it never came all the way');
    same(
      Math.max(...steps) < 45,
      `it went ${Math.max(...steps).toFixed(0)}% of its height in one frame`,
    );
    same(paper.at(-1) === 100, 'it is still there');
    await tidy(tab, before);
  },

  // Its longest words, on every screen: on a phone on its side there is hardly any height (#307).
  'the paper for a station that never sounds is all on the screen': async (size) => {
    const tab = await onAir(size);
    const before = await strewn(tab);
    // With Android's gesture bar, which lifts it.
    if (!size.desktop) {
      await tab.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 24 } });
    }
    await tab.evaluate('window.__startMs = 1e9');
    await click(tab, (await others(tab))[0]);
    await wait(300);
    await tab.evaluate(`window.__audio.say('error')`);
    await until(tab, 'the paper', `Boolean(document.querySelector('.player-gone'))`);
    await wait(500);
    const { title, top, left, right, key } = await tab.evaluate(`(() => {
      const paper = document.querySelector('.player-gone');
      const r = paper.getBoundingClientRect();
      return { title: paper.querySelector('.paper-title').textContent, top: r.top, left: r.left,
        right: innerWidth - r.right, key: paper.querySelector('.player-again').offsetHeight };
    })()`);
    same(title === 'Not reaching you', `it says "${title}"`);
    same(
      Math.min(top, left, right) >= 0,
      `it is cut off: ${Math.min(top, left, right).toFixed(0)}px`,
    );
    same(key >= 40, `Try again is ${key}px tall`);
    await tab.evaluate(`window.__audio.say('playing')`);
    await wait(400);
    await tidy(tab, before);
  },

  // Miles, 26 Dec 2026: "Hold, then say so".
  'a hiccup moves nothing, a long one dims the light and says so': async (size) => {
    const tab = await onAir(size);
    const before = await strewn(tab);
    await watch(tab, ...DECK, '.tune');
    await tab.evaluate(`window.__audio.say('waiting')`);
    await wait(1500);
    const held = await frames(tab);
    clean(held, 'the hiccup', ...DECK);
    same(
      held.every((f) => f.strip === 'playing' && !f.parts['.tune']),
      'the strip tuned, and nobody had',
    );
    const lit = held.map((f) => f.parts['.light-tube'].shows);
    same(Math.min(...lit) > 0.95, 'the light dimmed for a hiccup');
    await until(
      tab,
      'the words',
      `document.querySelector('.strip-foot').textContent === 'Catching up'`,
    );
    await wait(800);
    const dim = await frames(tab);
    clean(dim, 'saying so', ...DECK);
    same(dim.at(-1).parts['.light-tube'].shows < 0.6, 'the light did not dim');
    await tab.evaluate(`window.__audio.say('playing')`);
    await wait(900);
    const back = await frames(tab);
    clean(back, 'the sound is back', ...DECK);
    same(back.at(-1).parts['.light-tube'].shows > 0.95, 'the light did not come back');
    same(
      back.every((f) => f.strip === 'playing'),
      'it tuned when the sound came back',
    );
    await tidy(tab, before);
  },

  'Stop in the middle of tuning: the dial goes, and nothing blinks': async (size) => {
    const tab = await onAir(size);
    await tab.evaluate('window.__startMs = 60000');
    const [key] = await others(tab);
    await click(tab, key);
    await wait(500);
    await watch(tab, '.tune-card', '.light-tube');
    await click(tab, '.bk-stop');
    await wait(900);
    const seen = await frames(tab);
    clean(seen, 'stopped', '.tune-card');
    same(!seen.at(-1).parts['.tune-card'], 'the dial is still there');
  },

  'Stop half warm: the light goes out from there, and the key settles': async (size) => {
    const tab = await onAir(size);
    await tab.evaluate('window.__startMs = 60000');
    const [key] = await others(tab);
    await click(tab, key);
    const before = await strewn(tab);
    await wait(2300); // the sign is nearly up, and the key has shivered all along
    await tab.evaluate(`(() => {
      const [tube, key] = ['.light-tube', ${JSON.stringify(key)}].map((s) => document.querySelector(s));
      window.__going = [];
      const read = () => {
        window.__going.push([Number(getComputedStyle(tube).opacity), Number.parseFloat(getComputedStyle(key).rotate) || 0]);
        if (window.__going.length < 40) requestAnimationFrame(read);
      };
      read();
      document.querySelector('.bk-stop').click();
    })()`);
    await wait(900);
    const going = await tab.evaluate('window.__going');
    const step = (i) => Math.max(...going.slice(1).map((now, n) => Math.abs(now[i] - going[n][i])));
    same(going[0][0] > 0.3, 'the light had not come on, so this says nothing');
    same(step(0) < 0.3, `the light went by ${step(0).toFixed(2)} in one frame`);
    same(step(1) < 0.6, `the key turned ${step(1).toFixed(2)} degrees in one frame`);
    await tidy(tab, before);
  },

  'a second and a third key: the card stays and the needle turns round': async (size) => {
    const tab = await onAir(size);
    await tab.evaluate('window.__startMs = 60000');
    const keys = await others(tab);
    await click(tab, keys[0]);
    await wait(420);
    await watch(tab, '.tune-card', '.tune-run', '.tune-needle');
    await click(tab, keys.at(-1));
    await wait(450);
    await click(tab, keys[1]);
    await wait(1500);
    const seen = await frames(tab);
    clean(seen, 'turned', '.tune-card', '.tune-run', '.tune-needle');
    same(Math.min(...seen.map((f) => f.parts['.tune-card'].shows)) > 0.99, 'the card faded');
  },

  'Stop in the house stays down until the house has stopped': async (size) => {
    const tab = await open(size, { prefix: 'slow' });
    await until(tab, 'the station', `document.querySelector('.strip').dataset.state === 'playing'`);
    await wait(700);
    await watch(tab, '.bk-stop', '.strip');
    await click(tab, '.bk-stop');
    await until(tab, 'it to stop', `document.querySelector('.strip').dataset.state === 'stopped'`);
    await wait(500);
    const seen = await frames(tab);
    const rest = seen[0].parts['.bk-stop'].y;
    const pressed = seen.findIndex((f) => f.parts['.bk-stop'].y > rest + 3);
    same(pressed > 0, 'Stop did not go down');
    const up = seen.findIndex((f, i) => i > pressed && f.parts['.bk-stop'].y < rest + 1);
    same(seen[up]?.strip === 'stopped', 'Stop came up while the station was still on');
  },

  'the check finds a jump, a blink, what is left behind, and nothing else': at(
    ({ w }) => w === 390,
    async (size) => {
      const tab = await open(size);
      await tab.evaluate(`(() => {
        const box = document.createElement('div');
        box.id = 'probe';
        box.style.cssText = 'position:fixed;left:0;top:0;width:40px;height:40px;background:#000;z-index:99';
        document.body.append(box);
      })()`);
      const before = await strewn(tab);
      await tidy(tab, before);
      const run = async (script) => {
        await watch(tab, '#probe');
        await tab.evaluate(`(() => { const el = document.getElementById('probe'); ${script} })()`);
        await wait(450);
        return faults(await frames(tab), '#probe');
      };
      const quiet = await run(
        `el.animate({ translate: ['0 0', '0 300px'], opacity: [1, 0.3] }, { duration: 200, easing: 'ease-out', fill: 'forwards' })`,
      );
      same(!quiet.length, `it calls a fast move a fault: ${quiet}`);
      const missed = async (script) => {
        await tab.evaluate(`(() => { const el = document.getElementById('probe'); ${script} })()`);
        return tidy(tab, before).then(
          () => true,
          () => false,
        );
      };
      const cancel = 'el.getAnimations().forEach((a) => a.cancel());';
      same(!(await missed('')), 'it did not find an animation that still holds');
      same(await missed(cancel), 'it finds something where nothing is');
      same(!(await missed(`el.style.scale = '1.1'`)), 'it did not find a style left behind');
      same(
        !(await missed(`el.style.scale = ''; document.body.append(document.createElement('b'))`)),
        'it did not find a copy left behind',
      );
      const jump = await run(`${cancel} el.style.opacity = 1; el.style.translate = '0 40px'`);
      same(/jumped/.test(jump), 'it did not find a jump');
      const blink = await run('el.remove()');
      same(/gone in one frame/.test(blink), 'it did not find a blink');
    },
  ),
};

let taken = { failed: 1, gaveUp: 0 };
try {
  taken = await live.take(SCENES, { sizes: SIZES, wanted });
} finally {
  await live.stop();
}
process.exit(taken.failed ? 1 : taken.gaveUp ? 2 : 0);
