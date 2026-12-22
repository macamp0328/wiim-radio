// The film of the paper (#169): out of a key, free, rolled up, over to where the sheet goes, and
// unrolled as the Last 10. Every picture of it is worked out from its time alone, so it can stand
// still at any moment, turn round at any moment, and be played by the browser without this script.
//
// Only `transform` and `opacity` ever change. A piece of paper gets longer or shorter inside a
// window that cuts it off: the window goes one way and the paper in it the other way by as much, so
// the paper stands still and only its foot moves.

// ---- The feel. Turn these. Times in ms, sizes in px. --------------------------------------
/** The hold: how long the slip takes to come up to PEEK. The same as the long press itself. */
export const HOLD = 500;
/** The same way up when a key was pressed, not held (Shift and Enter, the Last 10 key). */
export const POP = 140;
/** And back down it, at the end of the way home. */
const SINK = 250;
/** How much of the slip shows at the end of the hold, and when it is fully out. */
export const PEEK = 62;
export const FEED = 112;
/** What even a tap gets to see of it. */
const SLIVER = 7.5;
/** The rest of the slip feeds out; it flies, rolling itself up; it unrolls as the sheet. */
export const OUT = 170;
export const FLY = 300;
export const UNROLL = 400;
export const ALL = OUT + FLY + UNROLL;
/** Closing is the same film backwards, this many times as fast. */
export const BACK = 1.8;
/** The way over: how high it swings, and how far it tilts (degrees). */
const ARC = 46;
const TILT = 9;
/** The rolled-up paper: how thick at first, and when nearly all of it is off the roll. */
const THICK = 30;
const THIN = 12;
/** The roll is a little wider than its paper. */
const LIP = 4;
/** The slip is this much narrower than its key, and never wider or narrower than a slip. */
const INSET = 26;
const WIDEST = 140;
const NARROWEST = 60;
/** The slip keeps this far from the top of the page. */
const MARGIN = 2;
/** The sheet's hard shadow reaches this far under it (.sheet, parts.css). */
export const SHADOW = 10;
/** The outline of the roll. */
const LINE = 3;

// ---- Where it goes ------------------------------------------------------------------------
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Shape {
  /** The middle of the slip, and the edge it comes out from behind. */
  x: number;
  foot: number;
  width: number;
  /** How much shows after the hold, and fully out: less than PEEK and FEED near the page's top. */
  peek: number;
  feed: number;
  /** How long the first part takes, up to 0 on the film's clock. */
  rise: number;
  /** Which way it tilts: outwards. */
  side: 1 | -1;
  /** Where the sheet lies. Not known until the sheet is on the page. */
  to: Box | null;
}

export function shapeOf(key: Box, foot: number, page: number, rise: number, to: Box | null): Shape {
  const x = key.left + key.width / 2;
  const room = Math.max(24, foot - MARGIN);
  return {
    x,
    foot,
    width: Math.min(WIDEST, Math.max(NARROWEST, key.width - INSET)),
    peek: Math.min(PEEK, room),
    feed: Math.min(FEED, room),
    rise,
    side: x < page / 2 ? -1 : 1,
    to,
  };
}

/** The way home ends quicker than the hold began. */
export const homeward = (shape: Shape): Shape => ({ ...shape, rise: SINK });

// ---- One picture --------------------------------------------------------------------------
const part = (v: number, from: number, length: number) =>
  Math.max(0, Math.min(1, (v - from) / length));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const smooth = (p: number) => p * p * (3 - 2 * p);
const settle = (p: number) => 1 - (1 - p) ** 3;

/** How much of the slip shows `p` of the way through the hold: a sliver at once, then the rest. */
export const peeking = (p: number, peek = PEEK) =>
  SLIVER * Math.min(1, p * 6) + (peek - SLIVER) * smooth(p);

export interface Picture {
  /** The top edge of the paper, its middle, how much of it is off the roll, and its tilt. */
  x: number;
  y: number;
  shows: number;
  tilt: number;
  /** The paper is the slip, or it is the sheet. */
  is: 'slip' | 'sheet';
  roll: { width: number; thick: number };
  /** How much of the sheet's shadow has come out from under the roll. */
  shadow: number;
  dim: number;
}

/** Where everything is at `v`: from -rise (inside the key) over 0 (the hold is done) to ALL. */
export function picture(s: Shape, v: number): Picture {
  const none = { width: s.width + 2 * LIP, thick: 0 };
  if (v <= OUT || !s.to) {
    const shows =
      v < 0
        ? peeking(part(v, -s.rise, s.rise), s.peek)
        : mix(s.peek, s.feed, settle(part(v, 0, OUT)));
    const dim = s.to ? part(v, OUT / 2, FLY) : 0;
    return {
      x: s.x,
      y: s.foot - shows,
      shows,
      tilt: 0,
      is: 'slip',
      roll: none,
      shadow: 0,
      dim,
    };
  }
  const { to } = s;
  const middle = to.left + to.width / 2;
  const dim = part(v, OUT / 2, FLY);
  if (v < OUT + FLY) {
    const p = part(v, OUT, FLY);
    const over = smooth(p);
    const curl = smooth(part(p, 0, 0.45));
    // It widens when nearly all of it is on the roll, so the paper itself is never stretched.
    const wide = smooth(part(p, 0.38, 0.62));
    const from = s.foot - s.feed;
    // Not so high that the roll leaves the page.
    const arc = Math.max(0, Math.min(ARC, (from + to.top) / 2 - THICK));
    const swing = Math.sin(Math.PI * p);
    return {
      x: mix(s.x, middle, over),
      y: mix(from, to.top, over) - swing * arc,
      shows: s.feed * (1 - curl),
      tilt: s.side * swing * TILT,
      is: 'slip',
      roll: {
        width: mix(s.width, to.width, wide) + 2 * LIP,
        thick: THICK * Math.min(1, curl * 2.5),
      },
      shadow: 0,
      dim,
    };
  }
  const p = part(v, OUT + FLY, UNROLL);
  const off = settle(p);
  const last = part(p, 0.8, 0.2);
  return {
    x: middle,
    y: to.top,
    shows: off * to.height,
    tilt: 0,
    is: 'sheet',
    roll: { width: to.width + 2 * LIP, thick: mix(THICK, THIN, off) * (1 - last) },
    shadow: SHADOW * last,
    dim,
  };
}

// ---- The same picture, for the elements ----------------------------------------------------
/** The parts of the page the film moves. Each lies at its layer's top left corner. */
export const PARTS = ['window', 'slip', 'rollInk', 'rollFace', 'endLeft', 'endRight'] as const;
export const SHEET_PARTS = ['sheetWindow', 'sheet', 'scrim'] as const;
/** All that moves until the slip is free of its key. */
export const KEY_PARTS = ['window', 'slip'] as const;
export type Part = (typeof PARTS)[number] | (typeof SHEET_PARTS)[number];

/** The size each part of the roll is made at. The film only ever makes it smaller. */
export const rollSize = (s: Shape) => ({
  width: (s.to?.width ?? s.width) + 2 * LIP,
  thick: THICK,
  face: THICK - 2 * LINE,
  end: 10,
});

const n = (value: number) => String(Math.round(value * 1000) / 1000);
const move = (x: number, y: number) => `translate(${n(x)}px, ${n(y)}px)`;

export function draw(s: Shape, v: number): Record<Part, Keyframe> {
  const at = picture(s, v);
  const size = rollSize(s);
  const lay = `${move(at.x, at.y)} rotate(${n(at.tilt)}deg)`;
  const slip = at.is === 'slip' ? at.shows : 0;
  const { width, thick } = at.roll;
  const top = at.shows - thick / 2;
  const face = Math.max(0, thick - 2 * LINE);
  const sheet = at.is === 'sheet' && s.to ? at.shows + at.shadow : 0;
  const whole = (s.to?.height ?? 0) + SHADOW;
  const end = (x: number) =>
    `${lay} ${move(x - size.end / 2, top)} scale(1, ${n(thick / size.thick)})`;
  return {
    window: { transform: `${lay} ${move(-s.width / 2, slip - s.feed)}` },
    slip: { transform: move(0, s.feed - slip) },
    rollInk: {
      transform: `${lay} ${move(-width / 2, top)} scale(${n(width / size.width)}, ${n(thick / size.thick)})`,
    },
    rollFace: {
      transform: `${lay} ${move(-width / 2, top + (thick - face) / 2)} scale(${n(width / size.width)}, ${n(face / size.face)})`,
    },
    endLeft: { transform: end(-width / 2) },
    endRight: { transform: end(width / 2) },
    sheetWindow: { transform: move(0, sheet - whole) },
    sheet: { transform: move(0, whole - sheet) },
    scrim: { opacity: n(at.dim) },
  };
}

/**
 * How far apart the pictures are that the browser is given. It fills in the ones between. Fewer
 * while the slip is in its key: that film is made while a finger may be tapping, and a tap must
 * not wait for it (measured: all parts at 10 ms kept a tap waiting for a frame on a slow phone).
 */
const STEP = 10;
const KEY_STEP = 20;

/** The film from inside the key: with a sheet to go to all of it, without one as far as OUT. */
export function reel(s: Shape): { length: number; parts: Partial<Record<Part, Keyframe[]>> } {
  const names: readonly Part[] = s.to ? [...PARTS, ...SHEET_PARTS] : KEY_PARTS;
  const length = (s.to ? ALL : OUT) + s.rise;
  const count = Math.ceil(length / (s.to ? STEP : KEY_STEP));
  const pictures = Array.from({ length: count + 1 }, (_, i) =>
    draw(s, (i / count) * length - s.rise),
  );
  const parts = Object.fromEntries(names.map((name) => [name, pictures.map((one) => one[name])]));
  return { length, parts };
}
