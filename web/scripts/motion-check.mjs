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
import { same, startLive, wait } from './design-check/live.mjs';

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
 * the page, an inline style that moves or hides. The little figures are never done, so not theirs.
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
const DECK = ['.strip', '.strip-title', '.strip-box', '.light-tube', '.keys-grid', '.shell-light'];

const at = (sizes, scene) => Object.assign(scene, { at: sizes });

const SCENES = {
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
