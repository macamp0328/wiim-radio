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
  return { parts };
}`;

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
