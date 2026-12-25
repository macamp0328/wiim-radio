// Where each station's tower stands on the screensaver, and how its mast leans, so that no two tangle
// (#434). A tower's foot is at its city; a crowded one rises, and leans a little, until its face is
// clear. A few stations of the East have an atlas pin instead, its face out at sea (air.ts says which).
// Pure, and the same places always give the same picture. Everything is in CSS pixels of a stage
// `wide` pixels across.
import { type Home, stepApart, type You } from '../map/atlas';
import { COUNTRY_HIGH, COUNTRY_WIDE } from '../map/country';
import { cross, fromLine, ISLANDS, onLand, type Point, placeOn } from '../map/geo';
import { settle } from '../map/settle';
import type { Kind } from './air';

export interface Standing {
  id: string;
  lat: number;
  lon: number;
  kind: Kind;
  shares?: string;
  pin?: boolean;
}

export interface Mast {
  foot: Point;
  /** Where its face is, or the middle of its two. */
  top: Point;
  kind: Kind;
  pin: boolean;
  faces: { id: string; at: Point }[];
}

export interface Towers {
  masts: Mast[];
  /** Each station's own city, under the pool of its signal. */
  cities: Map<string, Point>;
  you: You | null;
  /** The country on the stage: its corner, and pixels in one of its units, along and down. */
  land: { x: number; y: number; kx: number; ky: number };
  height: number;
}

/** The stage's height for its width, whoever listens and whatever plays. */
export const STAGE_SHAPE = 0.66;
/** The country lies back a little. */
export const TILT = 0.7;
/** A face on a stage this wide, as screensaver.css draws it. */
export const faceOn = (wide: number) => Math.max(25, wide * 0.058);

/** How high a face likes to stand over its foot, in faces. */
const TALL: Record<Kind, number> = {
  wired: 1.3,
  lattice: 1.12,
  skyscraper: 1.45,
  hill: 1.12,
  mountain: 1.15,
  roof: 1.02,
};

const offsets = (count: number): number[] =>
  Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 1.14);

export function layTowers(stations: readonly Standing[], home: Home, wide: number): Towers {
  const face = faceOn(wide);
  const height = Math.round(wide * STAGE_SHAPE);
  // A strip of sea on the right, so that the East has somewhere to go.
  const kx = (wide - 10 - face * 1.25) / COUNTRY_WIDE;
  const ky = kx * TILT;
  const land = { x: 6, y: height - COUNTRY_HIGH * ky - Math.max(12, face * 0.45), kx, ky };
  const draw = (p: Point): Point => ({ x: land.x + p.x * kx, y: land.y + p.y * ky });
  const dry = (p: Point) => onLand({ x: (p.x - land.x) / kx, y: (p.y - land.y) / ky });

  const real =
    home && Number.isFinite(home.lat) && Number.isFinite(home.lon)
      ? placeOn(home.lat, home.lon)
      : null;
  const you: You | null = real
    ? { ...draw(real.off ? ISLANDS[real.off] : real.at), off: real.off }
    : null;

  const cities = new Map<string, Point>();
  const groups = new Map<string, Standing[]>();
  const order = [...stations].sort(
    (a, b) => a.lon - b.lon || b.lat - a.lat || a.id.localeCompare(b.id, 'en', { numeric: true }),
  );
  for (const s of order) {
    cities.set(s.id, draw(placeOn(s.lat, s.lon).at));
    const key = s.shares ?? `alone ${s.id}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const list = [...groups.values()].map((members) => {
    const [one] = members as [Standing];
    return {
      members,
      kind: one.kind,
      pin: Boolean(one.pin) && members.length === 1,
      foot: { ...(cities.get(one.id) as Point) },
      across: offsets(members.length),
    };
  });
  // Feet stand a little apart, and never on the listener. A pin's dot needs less room than a tower.
  const feet = list.filter((m) => !m.pin).map((m) => m.foot);
  stepApart(feet, you, face * 0.55, face * 0.6);
  for (const m of list) {
    if (m.pin) stepApart([m.foot], you, 0, face * 0.36);
  }

  type Item = (typeof list)[number];
  const HARD = 60;
  const own = (i: number, top: Point): number => {
    const m = list[i] as Item;
    const { foot } = m;
    let cost = 0;
    if (m.pin) {
      const long = Math.hypot(top.x - foot.x, top.y - foot.y) / face;
      cost += 5 * Math.abs(long - 1.7);
      // The whole face over water, towards the open sea.
      for (const [x, y] of [
        [-0.55, 0],
        [0.4, 0],
        [-0.35, -0.45],
        [-0.35, 0.45],
      ] as const) {
        if (dry({ x: top.x + x * face, y: top.y + y * face })) cost += 25;
      }
      if (top.x < foot.x || top.y > height - face * 0.6) cost += 4 * HARD;
    } else {
      const lean = (top.x - foot.x) / face;
      const over = (foot.y - top.y) / face - TALL[m.kind];
      const slope = Math.abs(top.x - foot.x) / Math.max(1, foot.y - top.y);
      cost += 4 * lean * lean + (over > 0 ? 2.5 * over * over + 3 * over : 25 * over * over);
      // A mast may lean, not topple.
      if (slope > 0.3) cost += 90 * (slope - 0.3);
      if (slope > 0.6) cost += HARD;
      if (foot.y - top.y < face * 0.85) cost += 3 * HARD;
    }
    for (const off of m.across) {
      const x = top.x + off * face;
      if (x < face * 0.6 || x > wide - face * 0.6 || top.y < face * 0.75) cost += 8 * HARD;
      if (!you) continue;
      const d = Math.hypot(x - you.x, top.y - you.y) / face;
      if (d < 0.95) cost += 40 + HARD * (0.95 - d);
    }
    if (you && fromLine(you, foot, top) < face * 0.25) cost += 25;
    return cost;
  };
  /** A face, or two on one arm, against another's, and against its mast and what it stands on. */
  const blocks = (m: Item, top: Point, n: Item, other: Point): number => {
    let cost = 0;
    for (const off of m.across) {
      const p = { x: top.x + off * face, y: top.y };
      const d = fromLine(p, n.foot, other) / face;
      if (d < 0.62) cost += 12 + 40 * (0.62 - d);
      const base = Math.hypot(p.x - n.foot.x, p.y - n.foot.y + face * 0.2);
      if (!n.pin && base < face * 0.72) cost += 12;
    }
    return cost;
  };
  const pair = (i: number, top: Point, j: number, other: Point): number => {
    const m = list[i] as Item;
    const n = list[j] as Item;
    // Most are nowhere near each other, and this is asked a great many times.
    const room = face * 2.4;
    if (Math.max(m.foot.x, top.x) + room < Math.min(n.foot.x, other.x)) return 0;
    if (Math.max(n.foot.x, other.x) + room < Math.min(m.foot.x, top.x)) return 0;
    let cost = cross(m.foot, top, n.foot, other) ? HARD : 0;
    for (const a of m.across) {
      for (const b of n.across) {
        const x = (top.x + a * face - other.x - b * face) / 1.12;
        const d = Math.hypot(x, (top.y - other.y) / 1.14) / face;
        if (d < 1) cost += 25 + 90 * (1 - d);
      }
    }
    return cost + blocks(m, top, n, other) + blocks(n, other, m, top);
  };
  const { at } = settle({
    count: list.length,
    start: (i, dice) => {
      const { foot, pin, kind } = list[i] as Item;
      if (pin) return { x: Math.min(wide - face * 0.7, foot.x + face * 1.6), y: foot.y + face };
      return {
        x: foot.x + (dice() - 0.5) * face,
        y: Math.max(face, foot.y - (TALL[kind] + dice() * 0.6) * face),
      };
    },
    own,
    pair,
    reach: face * 1.7,
    runs: 5,
    shakes: 1300,
  });
  const masts = list.map((m, i): Mast => {
    const top = at[i] as Point;
    return {
      foot: m.foot,
      top,
      kind: m.kind,
      pin: m.pin,
      faces: m.members.map((s, n) => ({
        id: s.id,
        at: { x: top.x + (m.across[n] as number) * face, y: top.y },
      })),
    };
  });
  return { masts, cities, you, land, height };
}

/** What still tangles: masts that cross, faces on faces, faces before another's mast, or on you. */
export function tangles({ masts, you }: Towers, wide: number) {
  const face = faceOn(wide);
  const t = { crossed: 0, touching: 0, hidden: 0, you: 0 };
  masts.forEach((a, i) => {
    masts.forEach((b, j) => {
      if (i === j) return;
      if (j > i && cross(a.foot, a.top, b.foot, b.top)) t.crossed++;
      for (const { at: p } of a.faces) {
        if (fromLine(p, b.foot, b.top) < face * 0.48) t.hidden++;
        for (const { at: q } of j > i ? b.faces : []) {
          if (Math.hypot(p.x - q.x, p.y - q.y) < face * 0.95) t.touching++;
        }
      }
    });
    if (you && a.faces.some(({ at: p }) => Math.hypot(p.x - you.x, p.y - you.y) < face * 0.6)) {
      t.you++;
    }
  });
  return t;
}
