// Where everything on the signal map goes: atlas pins (#434). Each station has a fine dot at its true
// place and a thin line to its face. Faces of the crowded East stand in a column out at sea; the rest
// find room by themselves near their dots. Pure, and the same places always give the same picture.
// Everything is in CSS pixels of a drawing `wide` pixels across.
import { COUNTRY_HIGH, COUNTRY_WIDE } from './country';
import { cross, fromLine, ISLANDS, type Point, placeOn, type Side } from './geo';
import { settle } from './settle';

export interface Site {
  id: string;
  lat: number;
  lon: number;
}

export type Home = { lat: number; lon: number } | null;

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Pin {
  /** Its true place, or a few pixels off it where dots would lie on each other. */
  pin: Point;
  /** The middle of its face. */
  chip: Point;
  /** The line's corner, for a face out at sea. */
  bend?: Point;
}

export interface You extends Point {
  /** Off the drawing, on this side: it stands on an island. */
  off: Side | null;
}

export interface Atlas {
  pins: Map<string, Pin>;
  you: You | null;
  /** The country on the drawing: its corner, and pixels in one of its units. */
  land: { x: number; y: number; k: number };
  wide: number;
  height: number;
  /** How many faces, letters or lines are still in each other's way. */
  clashes: number;
}

/** A face's tap box, and the room it needs from top to top, its letters with it. */
const CHIP = 40;
const DOWN = 45;
/** From the middle of a face to the drawing's edges. The panel's padding is room too. */
const EDGE = { x: 20, top: 20, bottom: 33 };
/** Dots closer than this look like one. */
const APART = 7;
/** East of this (in the country's units) a station's face goes out to sea. */
const EAST = 815;
/** Room over the country and under it, where the keys are. */
const OVER = 46;
const UNDER = 64;
/** Room for the column at sea. */
const SEA = CHIP + 8;
/** What the two keys take of the drawing's corner, from its left edge and its foot. */
export interface KeyRoom {
  width: number;
  height: number;
  /** The Road trip key is under Screensaver here, in a strip of sea of its own: this much of `height`. */
  below: number;
}
/** From this width the Road trip key fits beside Screensaver, clear of the column at sea and its lines. */
export const BESIDE = 360;
/** The keys in their corner (map.css): 3 from the left, 46 high and 9 up, 7 between them, or 13 one under the other. */
export const keyRoom = (wide: number): KeyRoom =>
  wide >= BESIDE
    ? { width: 302, height: 55, below: 0 }
    : { width: 153, height: 55 + 59, below: 59 };
/**
 * A patch of sea no face settles in, from the right and the foot. The bottle lay here (#321). It is
 * still kept clear: without it every face settles elsewhere, and KALX comes to lie south of KXLU.
 */
const CORNER = { right: SEA + 4, width: 52, height: 56 };
/** Half the listener's dot, with a little air. */
const DOT = 9;

const byPlace = (a: Site, b: Site) =>
  a.lon - b.lon || b.lat - a.lat || a.id.localeCompare(b.id, 'en', { numeric: true });

const known = (home: Home): home is { lat: number; lon: number } =>
  home !== null && Number.isFinite(home.lat) && Number.isFinite(home.lon);

const inside = (p: Point, r: Rect, by: number) =>
  p.x > r.left - by && p.x < r.right + by && p.y > r.top - by && p.y < r.bottom + by;

/** A face at `at`, or the letters that hang under it, lies over this dot. */
export const hides = (at: Point, dot: Point) =>
  Math.hypot(at.x - dot.x, at.y - dot.y) < 20 ||
  (Math.abs(at.x - dot.x) < 21 && dot.y > at.y && dot.y < at.y + 30);

/** Dots that lie on each other step apart, each to its own side, and off the listener's. */
export function stepApart(at: Point[], you: Point | null, apart: number, off: number): void {
  for (let round = 0; round < 60; round++) {
    at.forEach((a, i) => {
      for (const b of at.slice(i + 1)) {
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= apart) continue;
        const step = (apart - d) / 2 / d;
        a.x -= dx * step;
        a.y -= dy * step;
        b.x += dx * step;
        b.y += dy * step;
      }
      if (!you) return;
      const dx = a.x - you.x || 0.1;
      const dy = a.y - you.y;
      const d = Math.hypot(dx, dy);
      if (d >= off) return;
      a.x = you.x + (dx / d) * off;
      a.y = you.y + (dy / d) * off;
    });
  }
}

/** The sea under the country, with more of it where an island lies in the way of the land. */
const under = (off?: Side | null) => UNDER + (off === 'east' ? 38 : off === 'south' ? 20 : 0);

/** The room a map of this many stations asks for by itself, before any the screen has to spare. */
export function naturalHeight(wide: number, off?: Side | null): number {
  return Math.round(OVER + (COUNTRY_HIGH * (wide - SEA - 4)) / COUNTRY_WIDE + under(off));
}

/**
 * The picture, in the least height it is clear in: a crowd is given more. It hangs on the width alone.
 * If it hung on the room, which grows to hold it, the two would chase each other, and the faces would
 * jump whenever something under the map grew a little.
 */
export function layAtlas(sites: readonly Site[], home: Home, wide: number): Atlas {
  const off = known(home) ? placeOn(home.lat, home.lon).off : null;
  let best: Atlas | null = null;
  for (const extra of [0, 24, 48, 72, 96]) {
    const atlas = layIn(sites, home, wide, naturalHeight(wide, off) + extra);
    if (!best || atlas.clashes < best.clashes) best = atlas;
    if (best.clashes === 0) break;
  }
  return best as Atlas;
}

function layIn(sites: readonly Site[], home: Home, wide: number, height: number): Atlas {
  const k = (wide - SEA - 4) / COUNTRY_WIDE;
  // A key in a strip of its own is under all of this, and moves nothing.
  const keys = keyRoom(wide);
  const real = known(home) ? placeOn(home.lat, home.lon) : null;
  const free = height - COUNTRY_HIGH * k - OVER - under(real?.off);
  const land = { x: 4, y: OVER + free * 0.45, k };
  const draw = (p: Point): Point => ({ x: land.x + p.x * k, y: land.y + p.y * k });

  let you: You | null = null;
  if (real) {
    you = { ...draw(real.off ? ISLANDS[real.off] : real.at), off: real.off };
    // The faces out at sea are there already: it goes beside them, under Florida.
    if (real.off === 'east') you = { ...you, x: wide - SEA - 52, y: height };
    // Its city's name, under it, stays on the drawing, and clear of the keys and that patch.
    if (real.off) {
      const y = Math.min(you.y, height - CORNER.height - 32);
      you = { ...you, x: Math.max(50, you.x), y };
    }
  }

  const list = [...sites].sort(byPlace).map((site) => {
    const { at } = placeOn(site.lat, site.lon);
    return { id: site.id, east: at.x, pin: draw(at) };
  });
  stepApart(
    list.map((s) => s.pin),
    you,
    APART,
    DOT + 3,
  );

  // The column at sea takes the most eastern first, as many as it has room for.
  const most = Math.max(0, Math.floor((height - EDGE.top - EDGE.bottom) / DOWN) + 1);
  const sea = list
    .filter((s) => s.east > EAST)
    .sort((a, b) => b.east - a.east)
    .slice(0, most)
    .sort((a, b) => a.pin.y - b.pin.y || a.pin.x - b.pin.x);
  const pins = new Map<string, Pin>();
  const step =
    sea.length > 1
      ? Math.min(DOWN + 7, (height - EDGE.top - EDGE.bottom) / (sea.length - 1))
      : DOWN;
  const run = step * (sea.length - 1);
  const middle = sea.reduce((sum, s) => sum + s.pin.y, 0) / (sea.length || 1);
  const first = Math.max(EDGE.top, Math.min(height - EDGE.bottom - run, middle - run / 2));
  const lines: [Point, Point][] = [];
  sea.forEach((s, i) => {
    const chip = { x: wide - EDGE.x, y: first + i * step };
    const bend = { x: wide - SEA - 2, y: chip.y };
    lines.push([s.pin, bend]);
    pins.set(s.id, { pin: s.pin, chip, bend });
  });

  const rest = list.filter((s) => !pins.has(s.id));
  const key: Rect = {
    left: 0,
    top: height - keys.height + keys.below,
    right: keys.width,
    bottom: height,
  };
  const corner: Rect = {
    left: wide - CORNER.right - CORNER.width,
    top: height - CORNER.height,
    right: wide - CORNER.right,
    bottom: height,
  };
  const HARD = 60;
  const own = (i: number, at: Point): number => {
    const { pin } = rest[i] as (typeof rest)[number];
    const long = Math.hypot(at.x - pin.x, at.y - pin.y);
    // Near its dot, but not over it; over it rather than under, as a pin stands.
    let cost = Math.abs(long - 34) / 2 + (at.y > pin.y ? 2 : 0);
    if (long < 27) cost += HARD;
    if (
      at.x < EDGE.x ||
      at.x > wide - SEA - CHIP / 2 ||
      at.y < EDGE.top ||
      at.y > height - EDGE.bottom
    ) {
      cost += 4 * HARD;
    }
    // Its letters hang below it, lowest while it plays.
    if (inside(at, { ...key, top: key.top - 14 }, CHIP / 2 + 3)) cost += 3 * HARD;
    if (inside(at, corner, CHIP / 2)) cost += HARD;
    if (you) {
      const over = you.off
        ? // Its island, and the city's name under it.
          Math.abs(at.x - you.x) < 50 + CHIP / 2 && at.y > you.y - 34 && at.y < you.y + 46
        : Math.hypot(at.x - you.x, at.y - you.y) < CHIP / 2 + DOT;
      if (over) cost += HARD;
      if (fromLine(you, pin, at) < DOT) cost += HARD / 2;
    }
    for (const s of sea) if (hides(at, s.pin)) cost += HARD;
    for (const [a, b] of lines) {
      if (fromLine(at, a, b) < 17) cost += 14;
      if (cross(pin, at, a, b)) cost += 20;
    }
    return cost;
  };
  const pair = (i: number, at: Point, j: number, other: Point): number => {
    const a = (rest[i] as (typeof rest)[number]).pin;
    const b = (rest[j] as (typeof rest)[number]).pin;
    let cost = 0;
    const x = Math.abs(at.x - other.x) / CHIP;
    const y = Math.abs(at.y - other.y) / DOWN;
    if (x < 1 && y < 1) cost += HARD + HARD * Math.min(1 - x, 1 - y);
    if (hides(at, b)) cost += HARD;
    if (hides(other, a)) cost += HARD;
    if (cross(a, at, b, other)) cost += HARD;
    if (fromLine(at, b, other) < 17) cost += 14;
    if (fromLine(other, a, at) < 17) cost += 14;
    return cost;
  };
  const { at } = settle({
    count: rest.length,
    start: (i, dice) => {
      const { pin } = rest[i] as (typeof rest)[number];
      return { x: pin.x + (dice() - 0.5) * 40, y: pin.y - 34 };
    },
    own,
    pair,
    reach: 90,
  });
  let clashes = 0;
  rest.forEach((s, i) => {
    const chip = at[i] as Point;
    pins.set(s.id, { pin: s.pin, chip });
    if (own(i, chip) >= HARD) clashes++;
    for (let j = i + 1; j < rest.length; j++) {
      if (pair(i, chip, j, at[j] as Point) >= HARD) clashes++;
    }
  });
  return { pins, you, land, wide, height: height + keys.below, clashes };
}
