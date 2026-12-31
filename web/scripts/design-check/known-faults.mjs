// Faults that were there when the design check was written (22 Dec 2026), each with the session of
// the design sweep that owns it. They do not fail the check; anything not in this list does.
//
// Fixed one? Take its line out (a full run says which lines are no longer needed). Never add a line
// to get a pull request through: fix it, or ask its owner.
//
//   check   what kind of fault (the headings are in ../design-check.mjs, WORDS)
//   sel     the selector as the check prints it, or the page for a whole-page fault
//   phone   true: only a real phone shows it (--port), so a run on the Mac does not miss it
export const KNOWN = [];

// Looks like a fault to a ruler, and is meant. Each needs its reason. With `upTo`, only up to that
// many px: more is a fault again. With `at`, only in the places that hold one of these words (a place
// reads `#/bench/screensaver "A short phone" @427x817`): anywhere else it is a fault again.
export const ON_PURPOSE = [
  // The screensaver's lines under the song, in the order they are given up.
  ...[
    '.saver-who',
    '.saver-show',
    '.saver-next',
    '.saver-show span',
    '.saver-next span',
    '.saver-host',
  ].map((line) => ({
    check: 'short',
    sel: `${line} in .saver-words`,
    at: ['@320x568', '@360x640', '@897x295', '@568x320', '"A short phone"'],
    why: 'The screensaver drops its last lines whole when a small window has no room, so the song stays large. The Guide says the show and what is next.',
  })),
  {
    check: 'short',
    sel: '.well.road-song .readout in .well.road-song',
    why: 'The road trip keeps its card the same height while you drive, so it has one line for the song. An artist with no room beside it goes whole, and the deck and the strip have it as soon as the station is tuned.',
  },
  {
    check: 'answers',
    sel: '#/last10',
    upTo: 24,
    why: 'The sheet opens with its ten ruled lines and is written on. A title that needs two lines makes its own line one line of writing taller.',
  },
  {
    check: 'letters',
    sel: '.slip-line in .slip-window',
    at: ['"The paper: '],
    why: 'The slip is on its way out of its key (#169), so its last line is half out too. The bench holds the film still; on the page it is there for a moment.',
  },
  {
    check: 'letters',
    sel: '.slip-line',
    upTo: 3,
    at: ['"The paper: in the air"'],
    why: 'The paper is tilted in this frame and the ruler measures upright boxes, so a wide first letter seems to pass its line. Looked at on 23 Dec 2026: nothing is cut.',
  },
  {
    check: 'fold',
    sel: '.keys-grid',
    upTo: 2,
    at: ['@412x915 at 130%'],
    why: 'At this zoom Chrome draws the 3 px borders as 2, which CSS cannot know, so the foot lies up to 2 px lower than reckoned and touches the top of the city on a key that is down in the third row.',
  },
  {
    check: 'fold',
    sel: '.keys-grid',
    at: ['@390x844 at 200%'],
    why: 'The tray is lower than one key there, so there are no rows to move apart and its foot falls where it falls. The name and the city are whole.',
  },
  {
    check: 'contrast',
    sel: '.light-letters span',
    why: 'The ON AIR sign is dark when nothing plays (decisions.md, section 2). Its state is said in words for a screen reader.',
  },
];
