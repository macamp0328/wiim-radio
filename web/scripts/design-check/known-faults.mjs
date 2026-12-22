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
  { owner: 'sweep-deck', check: 'fold', sel: '.keys-grid' },
  { owner: 'sweep-deck', check: 'letters', sel: '.stkey-name', phone: true },
  { owner: 'sweep-deck', check: 'short', sel: '.stkey-name' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/guide' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/last10' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/map' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/more' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/saved' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/status' },
  { owner: 'sweep-deck', check: 'fonts', sel: '#/youtube' },
  // ---- sweep-views ----
  { owner: 'sweep-views', check: 'letters', sel: '.guide-plate-head' },
  { owner: 'sweep-views', check: 'letters', sel: '.guide-title' },
  { owner: 'sweep-views', check: 'letters', sel: '.guide-title in .guide-label' },
  { owner: 'sweep-views', check: 'letters', sel: '.saver-hand' },
  { owner: 'sweep-views', check: 'letters', sel: '.saver-name' },
  { owner: 'sweep-views', check: 'letters', sel: '.saver-title' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-hour in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-sub' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-sub in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-title' },
  { owner: 'sweep-views', check: 'short', sel: '.guide-title in .guide-grid' },
  { owner: 'sweep-views', check: 'short', sel: '.key.screen-back in .shell-side' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-lines p in .saver-words' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-run b in .saver-crawl' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-run li in .saver-crawl' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-show' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-show in .saver-words' },
  { owner: 'sweep-views', check: 'short', sel: '.saver-step' },
  { owner: 'sweep-views', check: 'large', sel: '.well.saver-logo img' },
  { owner: 'sweep-views', check: 'covered', sel: '.key.screen-back' },
  // ---- sweep-screens ----
  { owner: 'sweep-screens', check: 'letters', sel: '.more-streamer-name', phone: true },
  { owner: 'sweep-screens', check: 'letters', sel: '.saved-title', phone: true },
  { owner: 'sweep-screens', check: 'letters', sel: '.last10-artist' },
  { owner: 'sweep-screens', check: 'letters', sel: '.last10-title' },
  { owner: 'sweep-screens', check: 'letters', sel: '.status-link-title' },
  { owner: 'sweep-screens', check: 'short', sel: '.last10-artist' },
  { owner: 'sweep-screens', check: 'short', sel: '.last10-title' },
  { owner: 'sweep-screens', check: 'short', sel: '.saved-playlist' },
  { owner: 'sweep-screens', check: 'short', sel: '.saved-title' },
  { owner: 'sweep-screens', check: 'short', sel: '.status-feed-said' },
  { owner: 'sweep-screens', check: 'moves', sel: '.key.bk-song.bk-row' },
  { owner: 'sweep-screens', check: 'moves', sel: '.key.saved-song-key.saved-play' },
  { owner: 'sweep-screens', check: 'moves', sel: '.key.status-apply' },
  { owner: 'sweep-screens', check: 'moves', sel: '.key.status-link' },
  { owner: 'sweep-screens', check: 'moves', sel: '.panel.status-panel' },
  { owner: 'sweep-screens', check: 'moves', sel: '.paper' },
  { owner: 'sweep-screens', check: 'moves', sel: '.saved-badge' },
  { owner: 'sweep-screens', check: 'moves', sel: '.status-box' },
  { owner: 'sweep-screens', check: 'moves', sel: '.status-feed-row .led' },
  { owner: 'sweep-screens', check: 'moves', sel: '.status-streamer' },
  { owner: 'sweep-screens', check: 'answers', sel: '#/last10' },
  { owner: 'sweep-screens', check: 'answers', sel: '#/more' },
  { owner: 'sweep-screens', check: 'answers', sel: '#/youtube' },
];

// Looks like a fault to a ruler, and is meant. Each needs its reason.
export const ON_PURPOSE = [
  {
    check: 'contrast',
    sel: '.light-letters span',
    why: 'The ON AIR sign is dark when nothing plays (decisions.md, section 2). Its state is said in words for a screen reader.',
  },
];
