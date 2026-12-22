// Faults that were there when the design check was written (22 Dec 2026), each with the session of
// the design sweep that owns it. They do not fail the check; anything not in this list does.
//
// Fixed one? Take its line out (a full run says which lines are no longer needed). Never add a line
// to get a pull request through: fix it, or ask its owner.
//
//   check   what kind of fault (the headings are in ../design-check.mjs, WORDS)
//   sel     the selector as the check prints it, or the page for a whole-page fault
//   phone   true: only a real phone shows it (--port), so a run on the Mac does not miss it
export const KNOWN = [
  // ---- sweep-deck ----
  { owner: 'sweep-deck', check: 'letters', sel: '.stkey-name', phone: true },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/guide' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/map' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/more' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/saved' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/status' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/youtube' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/guide' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/map' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/more' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/saved' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/status' },
  { owner: 'sweep-deck', check: 'unseen', sel: '#/youtube' },
  // ---- sweep-views ----
  { owner: 'sweep-views', check: 'short', sel: '.guide-hour in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-sub' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-sub in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-title' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-title in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.key.screen-back in .shell-side' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-lines p in .saver-words' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-run b in .saver-crawl' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-run li in .saver-crawl' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-show in .saver-words' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-step' },
  { owner: 'sweep-views', check: 'covered', sel: '.key.screen-back' },
];

// Looks like a fault to a ruler, and is meant. Each needs its reason. With `upTo`, only up to that
// many px: more is a fault again.
export const ON_PURPOSE = [
  {
    check: 'answers',
    sel: '#/last10',
    upTo: 24,
    why: 'The sheet opens with its ten ruled lines and is written on. A title that needs two lines makes its own line one line of writing taller.',
  },
  {
    check: 'contrast',
    sel: '.light-letters span',
    why: 'The ON AIR sign is dark when nothing plays (decisions.md, section 2). Its state is said in words for a screen reader.',
  },
];
