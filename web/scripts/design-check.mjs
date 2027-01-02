// Is the page pixel perfect? Builds web/, opens every screen and every bench state of the BUILT page
// in headless Chrome at each phone size, and measures what the eye misses: letters cut off, things
// that change size, pictures that do not fit their frame, small tap targets, weak contrast, and
// anything off the screen or under the phone's gesture bar. web/README.md, "The design check".
//
//   npm run check:design                          about a minute; exits 1 on a new fault
//   npm run check:design -- --only=status,saved   only these screens and bench pages (words match)
//   npm run check:design -- --size=360x640        only this size
//   npm run check:design -- --shots               also a contact sheet per size in .shots/design/
//   npm run check:design -- --known               list the known faults too, each with its numbers
//   npm run check:design -- --port=9360           on a phone instead (web/README.md says how)
//   npm run check:design -- --values              list colours and type sizes that are not tokens
//
// Needs Google Chrome (or CHROME=/path/to/chrome) and the Node in .node-version. No dependency, no
// server to start, and nothing leaves this machine. Not part of `npm run check`, which has no browser.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { SCREEN_NAMES } from '../src/shell/routes.ts';
import { joinChrome, startChrome } from './design-check/chrome.mjs';
import { KNOWN, ON_PURPOSE } from './design-check/known-faults.mjs';
import { BEEN_HERE } from './design-check/live.mjs';
import { CLOCK_OFFSET_MS, SAMPLE_SET_NAMES, serve, TIME_ZONE } from './design-check/server.mjs';
import { valuesReport } from './design-check/values.mjs';

const { values: args } = parseArgs({
  options: {
    only: { type: 'string' },
    size: { type: 'string' },
    shots: { type: 'boolean' },
    known: { type: 'boolean' },
    values: { type: 'boolean' },
    port: { type: 'string' },
  },
});
const web = fileURLToPath(new URL('..', import.meta.url));
const phone = Boolean(args.port);
const TABS = phone ? 1 : 6; // a phone draws only the tab in front

// The phones, as their browser reports them. `inset` is Android's gesture bar.
const SIZES = [
  // Miles's phone, a Pixel 11 Pro, with Chrome's bar showing, at Android's two resolutions.
  { name: '427x817', w: 427, h: 817, dpr: 3 },
  { name: '427x817 at 2.25', w: 427, h: 817, dpr: 2.25 },
  { name: '360x640', w: 360, h: 640, dpr: 3 },
  { name: '360x800', w: 360, h: 800, dpr: 3 },
  { name: '384x832', w: 384, h: 832, dpr: 2.8125 },
  { name: '412x780', w: 412, h: 780, dpr: 2.625 },
  { name: '412x790', w: 412, h: 790, dpr: 2.625 }, // measured: a Pixel 9 with Chrome's bar showing
  { name: '412x915', w: 412, h: 915, dpr: 3.5 },
  { name: '320x568', w: 320, h: 568, dpr: 2 },
  // 412x915 enlarged to 130% with a browser's zoom: the page has fewer px to fill. (Android's own
  // text size changes nothing on a page in Chrome 133: measured at 1.3, same boxes to the pixel.)
  { name: '412x915 at 130%', w: 317, h: 704, dpr: 4.55 },
  // A phone with its browser's zoom at 150% to 200% (WCAG 1.4.4): two keys to a row, then one. Only
  // the pages in ZOOMED are looked at there, and a finger is as much smaller as the page is larger.
  { name: '390x844 at 150%', w: 260, h: 563, dpr: 3, zoomed: 1.5 },
  { name: '390x844 at 175%', w: 223, h: 482, dpr: 3.5, zoomed: 1.75 },
  { name: '390x844 at 200%', w: 195, h: 422, dpr: 4, zoomed: 2 },
  { name: '915x412', w: 915, h: 412, dpr: 2.625 },
  // Miles's phone on its side: two columns, and hardly any height.
  { name: '897x295', w: 897, h: 295, dpr: 2.25 },
  // A small phone on its side (#350), which gets the two columns too.
  { name: '568x320', w: 568, h: 320, dpr: 2 },
  { name: '667x375', w: 667, h: 375, dpr: 2 },
  { name: '1180x820', w: 1180, h: 820, dpr: 2, desktop: true },
  { name: '1440x900', w: 1440, h: 900, dpr: 1, desktop: true },
  { name: '1920x1080', w: 1920, h: 1080, dpr: 1, desktop: true },
].map((s) => ({ ...s, inset: s.desktop ? 0 : Math.round(24 / (s.zoomed ?? 1)) }));
// On a phone: its own size, whatever that is (filled in when it answers).
const PHONE = { name: 'phone', w: 0, h: 0, dpr: 1, inset: 0, phone: true };
const sizes = phone
  ? [PHONE]
  : args.size
    ? SIZES.filter((s) => s.name.startsWith(args.size))
    : SIZES;
// The other sample sets are looked at here only: Miles's phone and the smallest one of today.
const SMALL = '360x640';
const SET_SIZES = ['phone', '427x817', SMALL];
const SIDEWAYS = ['568x320', '667x375'];
const ZOOMED = {
  pages: [
    '#/',
    '#/more',
    '#/guide',
    '#/last10',
    '#/map',
    '#/stations',
    '#/changes',
    '#/screensaver',
    '#/saved',
    '#/status',
  ],
  sets: ['house', 'hosted', 'stopped'],
};
// What moves when something happens or comes late.
const FLOW_SIZES = [...SET_SIZES, '1180x820'];

const ROUTES = ['#/', ...SCREEN_NAMES.map((name) => `#/${name}`), '#/last10/7'];
const BENCHES = [
  ...readdirSync(join(web, 'src/features')).map((name) => `#/bench/${name}`),
  '#/bench/theme',
];

// Parts that are one size, in one place, whatever the house is doing. `not`: sample sets where the
// design itself says otherwise (docs/design/decisions.md).
const FIXED_PARTS = {
  '.shell-header': {},
  '[data-slot="light"]': {},
  '[data-slot="more-key"]': {},
  // The public site has no Save key, so its four keys are wider (#186).
  '.bottom-keys > *': { not: ['phone', 'hosted', 'locked'] },
  // Folds to one line when nothing plays; says so when no speaker answers.
  '[data-slot="strip"]': { not: ['stopped', 'phone', 'no-speakers', 'hosted', 'locked'] },
  '[data-slot="keys"]': { not: ['stopped', 'phone', 'no-speakers', 'hosted', 'locked'] },
  '.stkey': { first: true, not: ['stopped', 'phone', 'no-speakers', 'hosted', 'locked'] },
};

// What a person does, and what must not move when they do it. `press` is a selector; `song` is
// what the pretend dashboard does. Layout is compared, so a key that sinks when pressed is no move.
const FILLING = [
  '#/',
  '#/last10',
  '#/status',
  '#/saved',
  '#/more',
  '#/guide',
  '#/map',
  '#/knobs',
  '#/stations',
  '#/changes',
];
const FLOWS = [
  // A slow first load, one slow thing at a time.
  ...FILLING.flatMap((page) => [
    { name: 'answers late', page, late: 'answers' },
    { name: 'fonts late', page, late: 'fonts' },
  ]),
  { name: 'logos late', page: '#/', late: 'logos' },
  { name: 'every song changes to a long one', page: '#/', song: 'long' },
  { name: 'every song changes to a short one', page: '#/', song: 'short' },
  { name: 'the song has no artist or length', page: '#/', song: 'bare' },
  { name: 'Save pressed', page: '#/', press: '.bottom-keys .bk-song' },
  { name: 'Share pressed', page: '#/', press: '.bottom-keys .bk-song + .bk-song' },
  { name: 'Save pressed on a row', page: '#/last10', press: '.last10-row:nth-child(2) .bk-song' },
  {
    name: 'Share pressed on a row',
    page: '#/last10',
    press: '.last10-row:nth-child(2) .bk-song + .bk-song',
  },
  { name: 'Sync pressed', page: '#/saved', press: '[data-action="sync"]' },
  { name: 'Share pressed on a row', page: '#/saved', press: '.screen-body li .bk-song' },
  {
    name: 'Bring up to date pressed once',
    page: '#/status',
    set: 'needs-look',
    press: '.status .key',
  },
];

// The check checks itself: each of these faults is put into the page and has to be found. The first
// two are the ones that an earlier review looked straight at and missed.
const BREAKS = [
  ['small', '.stkey-logo', '.well.stkey-logo[data-tone="white"] { padding: 1px 5px !important }'],
  [
    'letters',
    '.strip-foot',
    '.panel.strip[data-tone="strip"] { height: 124px } .strip-foot { flex: 0 1 auto; padding-top: 5px; line-height: 1 }',
  ],
  ['tap', '.more-key', '.more-key { height: 30px !important; min-height: 0 !important }'],
  ['contrast', '.strip-artist', '.strip-artist { color: #b9a77f !important }'],
  ['safe', '.bk-stop', '.shell-deck-col { padding-bottom: 0 !important }'],
  ['off', '.more-key', '.shell { overflow: visible !important } .shell-more { translate: 60px }'],
  ['spill', '.bk-stop', '.bk-stop span { font-size: 64px !important }'],
  // Into the wall of a row's key, not out of its outer edge: the fault #511 was (1 px in from the edge).
  ['spill', '.link-row', '.link-row-title { position: relative; top: -14px !important }', '#/more'],
  ['covered', '.strip-title', '.strip-open { background: #fff !important }'],
  ['fold', '.keys-grid', '.keys-grid { flex: none !important; height: 130px }'],
  ['unseen', '#/more', '.shell .screen { translate: 0 100vh }', '#/more'],
];

// ---- the work ------------------------------------------------------------------------------

const started = Date.now();
const dist = mkdtempSync(join(tmpdir(), 'onair-dist-'));
await build({ root: web, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const inPage = readFileSync(new URL('design-check/in-page.js', import.meta.url), 'utf8');

const wanted = (page, extra = '') => {
  if (!args.only) return true;
  const name = page === '#/' ? 'deck' : page.replace('#/', '').replace('bench/', '');
  return args.only.split(',').some((w) => w === name.split('/')[0] || extra === w);
};

const jobs = [];
for (const size of sizes) {
  if (size.zoomed) {
    for (const page of ZOOMED.pages)
      for (const set of ZOOMED.sets) {
        if (set === 'hosted' && page === '#/saved') continue; // not on the public site yet
        jobs.push({ kind: 'look', page, set, size });
      }
    jobs.push({ kind: 'look', page: '#/', set: 'locked', size });
    jobs.push({ kind: 'look', page: '#/', set: 'hosted', size, first: true, note: 'first visit' });
    continue;
  }
  for (const page of BENCHES) jobs.push({ kind: 'look', page, set: 'house', size });
  for (const page of ROUTES) {
    jobs.push({ kind: 'look', page, set: 'house', size });
    if (!SET_SIZES.includes(size.name) || (phone && page !== '#/')) continue;
    for (const set of SAMPLE_SET_NAMES) {
      if (set === 'locked' && page !== '#/') continue; // a locked site shows the deck, whatever the address
      if (['hosted', 'phone'].includes(set) && ['#/saved', '#/knobs'].includes(page)) continue; // the public site has neither yet: it shows the deck
      if (set !== 'house') jobs.push({ kind: 'look', page, set, size });
    }
  }
  if (size.name === SMALL) {
    jobs.push({ kind: 'look', page: '#/', set: 'house', size, logos: 'fail', note: 'no logos' });
    for (const page of ['#/', '#/last10', '#/screensaver'])
      jobs.push({ kind: 'look', page, set: 'house', size, motion: true, note: 'with motion' });
  }
  // Somebody who has never been here: the public site with the welcome letter on it (#571), at every size.
  jobs.push({ kind: 'look', page: '#/', set: 'hosted', size, first: true, note: 'first visit' });
  // Sideways and small, the tray is at its tightest, so the bigger keys are looked at there too.
  // (Still, as a plain row: on the dial the keys that lean away are measured as if they were cut.)
  if (SIDEWAYS.includes(size.name))
    jobs.push({ kind: 'look', page: '#/', set: 'house', size, keys: 'big', note: 'big keys' });
  if (FLOW_SIZES.includes(size.name)) {
    for (const flow of FLOWS) jobs.push({ kind: 'flow', ...flow, size });
  }
}
const todo = jobs.filter((j) => wanted(j.page));
for (const fault of BREAKS)
  todo.unshift({
    kind: 'prove',
    page: fault[3] ?? '#/',
    size: phone ? PHONE : SIZES.find((s) => s.name === SMALL),
    fault,
  });
const faults = new Map(); // check + selector -> { check, sel, places: [...] }
/** Meant, but only in the places it names: anywhere else it is a fault like any other. */
const meantHere = (check, sel, by, place) =>
  ON_PURPOSE.some(
    (p) =>
      p.check === check &&
      p.sel === sel &&
      by <= (p.upTo ?? Infinity) &&
      p.at?.some((where) => place.includes(where)),
  );
function add(check, sel, text, by, place) {
  if (meantHere(check, sel, by, place)) return;
  const key = `${check}|${sel}`;
  const fault = faults.get(key) ?? { check, sel, text, by: 0, places: [] };
  if (by > fault.by || !fault.places.length) Object.assign(fault, { text, by });
  if (!fault.places.includes(place)) fault.places.push(place);
  faults.set(key, fault);
}

const shots = new Map(); // size name -> [{ title, w, h, data }]
const partSizes = new Map(); // size name + part -> [{ set, places }]
const pageErrors = new Set();

const LONG = [
  'Cumbia espantamuertos de la medianoche (The Avener rework)',
  'Sonido Gallo Negro y Los Ángeles Azules',
];
const SONGS = { long: LONG, short: ['Go', 'Ty'], bare: ['Studio session', ''] };

async function open(tab, job, name) {
  const { size } = job;
  if (!size.phone) {
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: size.w,
      height: size.h,
      deviceScaleFactor: size.dpr,
      mobile: !size.desktop,
    });
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: !size.desktop });
    await tab.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: size.inset } });
  }
  await tab.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-motion', value: job.motion ? 'no-preference' : 'reduce' },
      { name: 'pointer', value: size.desktop ? 'fine' : 'coarse' },
    ],
  });
  await tab.send('Emulation.setTimezoneOverride', { timezoneId: TIME_ZONE });
  tab.logos = job.logos ?? 'load';
  tab.pictures = Promise.withResolvers();
  if (tab.logos !== 'late') tab.pictures.resolve();
  // Another host name each time, so it is always a new document and never a hash change.
  await tab.send('Page.navigate', { url: server.url(name, job.page) });
}

async function look(tab, job, n) {
  const visitor = job.first ? 'first' : job.keys === 'big' ? 'bigkeys' : 'look';
  await open(tab, job, `${visitor}${n}--${job.set}`);
  const place = `${job.page}${job.set === 'house' ? '' : ` ${job.set}`}${job.note ? ` ${job.note}` : ''}`;
  // Its creature is a chunk of its own, so it comes a moment after the paper. (Zoomed far in it may
  // stay away, and the words are written then.)
  const greeted = `(async () => {
    const end = Date.now() + 8000;
    const there = () => Boolean(document.querySelector('.welcome .fig, .welcome-words[data-written]'));
    while (!there() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
    return there();
  })()`;
  if (job.first && !(await tab.evaluate(greeted)))
    throw new Error('the welcome letter did not come, so this look says nothing');
  const found = await tab.evaluate(
    `window.__design.look({ inset: ${job.size.inset}, tap: ${40 / (job.size.zoomed ?? 1)} })`,
  );
  for (const f of found) {
    add(
      f.check,
      f.sel,
      f.text,
      f.by,
      `${place}${f.state ? ` "${f.state}"` : ''} @${job.size.name}`,
    );
  }
  if (job.page === '#/') {
    // Whatever else is cut, one station key can be seen whole and tapped (#350).
    const none = await tab.evaluate(`(() => {
      const grid = document.querySelector('.keys-grid')?.getBoundingClientRect();
      const keys = [...document.querySelectorAll('.stkey')];
      return keys.length > 0 && !keys.some((key) => {
        const r = key.getBoundingClientRect();
        return r.top >= grid.top - 0.5 && r.bottom <= grid.bottom + 0.5 &&
          r.left >= grid.left - 0.5 && r.right <= grid.right + 0.5;
      });
    })()`);
    if (none)
      add('fold', '.keys-grid', 'not one whole station key shows', 1, `${place} @${job.size.name}`);
  }
  if (job.page === '#/' && !job.note) {
    const parts = await tab.evaluate(
      `window.__design.parts(${JSON.stringify(Object.keys(FIXED_PARTS))})`,
    );
    for (const [sel, places] of parts) {
      const key = `${job.size.name}|${sel}`;
      if (!partSizes.has(key)) partSizes.set(key, []);
      partSizes.get(key).push({ set: job.set, places });
    }
  }
  if (args.shots) await shoot(tab, job, place);
}

async function shoot(tab, job, place) {
  const frames = job.page.startsWith('#/bench')
    ? await tab.evaluate(`[...document.querySelectorAll('.bench-state')].map((f) => {
        const r = f.getBoundingClientRect();
        return { title: f.querySelector('figcaption').textContent, x: r.x, y: r.y + scrollY, width: r.width, height: Math.min(r.height, 1400) };
      })`)
    : [{ title: '', x: 0, y: 0, width: job.size.w, height: job.size.h }];
  const list = shots.get(job.size.name) ?? [];
  shots.set(job.size.name, list);
  for (const { title, ...clip } of frames) {
    const { data } = await tab.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 82,
      captureBeyondViewport: true,
      clip: { ...clip, scale: 1 / job.size.dpr },
    });
    list.push({ title: `${place} ${title}`, w: clip.width, h: clip.height, data });
  }
}

async function flow(tab, job, n) {
  const host = `${job.late ?? 'flow'}${n}--${job.set ?? 'house'}`;
  await open(tab, { ...job, motion: true, logos: job.late === 'logos' ? 'late' : 'load' }, host);
  const place = `${job.page} ${job.name} @${job.size.name}`;
  const moved = async () =>
    (await tab.evaluate('window.__design.moved()')).map(({ sel, was, now }) => {
      const [dx, dy, dw, dh] = now.map((v, i) => v - was[i]);
      const said = [
        dw || dh ? `size ${was[2]}x${was[3]} became ${now[2]}x${now[3]}` : '',
        dx || dy ? `moved ${dx},${dy} px` : '',
      ];
      const by = Math.max(...[dx, dy, dw, dh].map(Math.abs));
      const grew =
        sel.startsWith('.panel') && was[2] * was[3] > 0 && Math.max(Math.abs(dw), Math.abs(dh)) > 1;
      return { sel, by, grew, text: said.filter(Boolean).join(', ') };
    });
  if (job.late) {
    const page = (call) => tab.evaluate(`window.__design.${call}`);
    let moves = [];
    if (job.late === 'answers') {
      // The page stands there with nothing to show yet; then the answers come.
      await page(`until(() => window.__design.waiting(), 250)`);
      const from = await page('mark()');
      server.release(host);
      await page('until(() => window.__design.answered(), 450)');
      // What was there before and is not where it was, and what Chrome saw jump on the way.
      moves = (await tab.evaluate('window.__design.shifts'))
        .filter((s) => s.at > from && s.to[2] > 0)
        .map(({ sel, from, to }) => ({
          sel,
          by: Math.max(...to.map((v, i) => Math.abs(v - from[i]))),
          text: `${from.map(Math.round)} became ${to.map(Math.round)} (x, y, w, h)`,
        }));
    } else {
      // Once the first answer is drawn, nothing may move: not for a font, not for a logo.
      // (Half a second for what opens with a motion of its own, the strip.)
      await page('until(() => window.__design.answered(), 450)');
      await page('mark()');
      if (job.late === 'fonts') {
        server.release(host);
        await page('until(() => window.__design.fontsAt < Infinity, 200)');
      } else {
        tab.pictures.resolve();
        await page('settle(200)');
      }
    }
    const after = await moved();
    moves.push(...after);
    // A panel that stood there already and takes another size: a line of its own for each.
    if (job.late === 'answers')
      for (const m of after)
        if (m.grew) add('grows', m.sel, `${m.text} (when the first answer comes)`, m.by, place);
    // One cause, so one line for each screen, with those that move most.
    const worst = [...new Map(moves.sort((a, b) => a.by - b.by).map((m) => [m.sel, m])).values()];
    worst.reverse();
    if (worst.length)
      add(
        job.late,
        job.page,
        `${worst.length} things move, most of all ${worst
          .slice(0, 12)
          .map((m) => `${m.sel} ${m.text}`)
          .join('; ')}`,
        worst[0].by,
        place,
      );
    return;
  }
  const compare = async (when) => {
    for (const m of await moved()) add('moves', m.sel, `${m.text} (${when})`, m.by, place);
  };
  await tab.evaluate('window.__design.settle()');
  await tab.evaluate('window.__design.mark()');
  if (job.press) {
    const hit = await tab.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(job.press)});
      el?.click();
      return Boolean(el);
    })()`);
    if (!hit) throw new Error(`${place}: nothing matches ${job.press}`);
    await tab.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await compare('just after');
  } else {
    const [title, artist] = SONGS[job.song];
    for (const st of server.house(host).state.now.stations) {
      if (st.kind === 'programme' || !st.title) continue;
      Object.assign(st, { title, artist });
      if (job.song === 'bare') {
        delete st.started;
        delete st.duration;
      }
    }
    // The page asks again when it comes back into view.
    await tab.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
  }
  await tab.evaluate('window.__design.settle(250)');
  await compare('afterwards');
}

async function prove(tab, job, n) {
  const [check, sel, css] = job.fault;
  // A phone that keeps its gesture bar out of the page cannot show this one.
  if (check === 'safe' && !job.size.inset) return;
  await open(tab, job, `prove${n}--house`);
  await tab.evaluate('window.__design.settle()');
  await tab.evaluate(
    `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }))`,
  );
  const found = await tab.evaluate(
    `window.__design.look({ inset: ${job.size.inset}, tap: ${40 / (job.size.zoomed ?? 1)} })`,
  );
  if (!found.some((f) => f.check === check && f.sel.includes(sel)))
    throw new Error(`the check is broken: it does not find "${check}" on ${sel} with ${css}`);
}

const server = await serve(dist, phone ? 5183 : 0); // a phone reaches this Mac by one known port
const chrome = phone ? await joinChrome(args.port) : await startChrome();
let broken = null;
try {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(TABS, todo.length) }, async () => {
      const tab = await chrome.tab({ newWindow: !phone });
      await tab.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `window.__clockOffset = ${CLOCK_OFFSET_MS};
          if (location.hostname.startsWith('bigkeys')) localStorage.setItem('key-size', 'big');
          // The welcome letter comes to a first visitor only, with its creature standing on it.
          const first = location.hostname.startsWith('first');
          if (!first) ${BEEN_HERE};
          // The little figures (#277) walk about, so a page with them on never comes to rest. They are
          // off everywhere but More, where their row's words are measured; no figure is on that screen.
          if (first || location.hash === '#/more') localStorage.removeItem('figures');
          else localStorage.setItem('figures', 'off');
          ${inPage}`,
      });
      if (phone) {
        await open(tab, { page: '#/', size: PHONE }, 'size--house');
        await tab.evaluate('window.__design.settle()');
        const [w, h, dpr] = await tab.evaluate('[innerWidth, innerHeight, devicePixelRatio]');
        Object.assign(PHONE, { w, h, dpr });
        console.log(`phone: ${w}x${h} at ${dpr}`);
      }
      while (next < todo.length) {
        const n = next++;
        const job = todo[n];
        try {
          if (job.kind === 'prove') await prove(tab, job, n);
          else await (job.kind === 'flow' ? flow : look)(tab, job, n);
        } catch (error) {
          error.message = `${job.page} @${job.size.name}: ${error.message}`;
          throw error;
        }
        for (const e of tab.errors.splice(0)) pageErrors.add(`${job.page}: ${e.split('\n')[0]}`);
      }
    }),
  );
  if (args.shots) {
    const artist = phone ? await startChrome() : chrome;
    await contactSheets(await artist.tab());
    if (phone) await artist.stop();
  }
} catch (error) {
  broken = error;
} finally {
  await chrome.stop();
  server.stop();
  rmSync(dist, { recursive: true, force: true });
}
if (broken) {
  console.error(broken);
  process.exit(2);
}

/** Everything at one size on one picture. */
async function contactSheets(tab) {
  const dir = join(web, '.shots/design');
  mkdirSync(dir, { recursive: true });
  const esc = (s) => s.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
  for (const [size, list] of shots) {
    list.sort((a, b) => a.title.localeCompare(b.title));
    const wide = Math.max(...list.map((s) => s.w));
    const area = list.reduce((sum, s) => sum + (s.w + 12) * (s.h + 34), 0);
    const width = Math.min(8000, Math.max(wide + 24, Math.round(Math.sqrt(area * 1.6))));
    const html = `<!doctype html><style>
      body { margin: 12px; background: #777; font: 13px/16px system-ui; columns: auto ${wide}px; column-gap: 12px; }
      figure { margin: 0 0 12px; break-inside: avoid; } figcaption { color: #fff; height: 18px; overflow: hidden; }
      img { display: block; }</style>${list
        .map(
          (s) =>
            `<figure><figcaption>${esc(s.title)}</figcaption><img width="${s.w}" src="data:image/jpeg;base64,${s.data}"></figure>`,
        )
        .join('')}`;
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const { frameTree } = await tab.send('Page.getFrameTree');
    await tab.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
    const height = await tab.evaluate(
      'Promise.all([...document.images].map((i) => i.decode())).then(() => document.documentElement.scrollHeight)',
    );
    const { data } = await tab.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 80,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height, scale: Math.min(1, 16000 / height) },
    });
    const file = join(dir, `${size.replaceAll(' ', '-').replace('%', '')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`contact sheet ${file} (${list.length} pictures)`);
  }
}

// ---- parts that differ from one state of the house to another -------------------------------

for (const [key, seen] of partSizes) {
  const [size, sel] = key.split('|');
  const { not = [], first } = FIXED_PARTS[sel];
  const same = seen.filter((s) => !not.includes(s.set));
  const base = same.find((s) => s.set === 'house');
  if (!base) continue;
  for (const { set, places } of same) {
    const n = first ? 1 : Math.min(places.length, base.places.length);
    for (let i = 0; i < n; i++) {
      const [was, now] = [base.places[i], places[i]];
      const by = Math.max(...now.map((v, k) => Math.abs(v - was[k])));
      if (by >= 1)
        add(
          'moves',
          sel,
          `at ${was} (x, y, w, h) in "house" and ${now} in "${set}"`,
          by,
          `#/ ${set} @${size}`,
        );
    }
  }
}

// ---- the report ----------------------------------------------------------------------------

const WORDS = {
  letters: 'LETTERS CUT',
  short: 'SHORTENED',
  spill: 'SPILLS OUT',
  small: 'SMALL PICTURE',
  large: 'LARGE PICTURE',
  stretched: 'STRETCHED',
  tap: 'TAP TARGET',
  contrast: 'CONTRAST',
  off: 'OFF SCREEN',
  unseen: 'OPENS UNSEEN',
  safe: 'GESTURE BAR',
  covered: 'COVERED',
  fold: 'CUT EDGE',
  moves: 'MOVES',
  grows: 'GROWS',
  answers: 'FILLS IN',
  fonts: 'LATE FONTS',
  logos: 'LATE LOGOS',
};
const known = new Map(KNOWN.map((k) => [`${k.check}|${k.sel}`, k]));
const fresh = [];
const old = [];
for (const { check, sel, at, upTo = Infinity } of ON_PURPOSE)
  if (!at && faults.get(`${check}|${sel}`)?.by <= upTo) faults.delete(`${check}|${sel}`);
for (const [key, f] of faults) (known.has(key) ? old : fresh).push({ ...f, ...known.get(key) });
const order = Object.keys(WORDS);
const say = (f) => {
  const more = f.places.length - 1;
  console.log(`${WORDS[f.check].padEnd(14)} ${f.sel}`);
  console.log(`               ${f.text}`);
  console.log(`               ${f.places[0]}${more ? ` and ${more} more` : ''}`);
};
const sorted = (list) =>
  list.sort(
    (a, b) => order.indexOf(a.check) - order.indexOf(b.check) || a.sel.localeCompare(b.sel),
  );

for (const e of pageErrors) console.log(`PAGE ERROR     ${e}`);
for (const f of sorted(fresh)) say(f);
if (old.length) {
  const by = Map.groupBy(old, (f) => f.owner);
  for (const [owner, list] of by) {
    console.log(`known: ${list.length} for ${owner} (design-check/known-faults.mjs)`);
    if (args.known) for (const f of sorted(list)) say(f);
  }
}
if (!args.only && !args.size && !phone) {
  const gone = KNOWN.filter((k) => !k.phone && !faults.has(`${k.check}|${k.sel}`));
  for (const k of gone)
    console.log(`fixed: take it out of known-faults.mjs: ${k.check} ${k.sel} (${k.owner})`);
}
valuesReport(web, args.values);
const seconds = Math.round((Date.now() - started) / 1000);
const failed = fresh.length > 0 || pageErrors.size > 0;
console.log(
  `${failed ? 'FAILED' : 'ok'}: ${fresh.length} new faults, ${old.length} known, ${todo.length} pages in ${seconds} s`,
);
process.exit(failed ? 1 : 0);
