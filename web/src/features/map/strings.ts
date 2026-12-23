// The strings (#194): each station's line to the roof bends under a finger, slips off it and settles,
// and the one on air never quite comes to rest. Pure shapes, in map units; useStrings.ts drives
// them.
import type { Point } from './geo';

/** How far a finger can bend a string before it slips off it. */
export const SLIP = 14;
/** How fast a loose string dies down, in seconds, and when it counts as still. */
const DECAY = 0.45;
const STILL = 0.2;
/** The one on air: how far its middle swings, and how often. */
const HUM = 1.8;
const HUM_HZ = 2.2;

export interface Pluck {
  /** Where the finger holds it, else null: it is loose. */
  held: Point | null;
  /** How far out it was let go, to the side of its rest line, and when (seconds). */
  amp: number;
  since: number;
  /** Where along it it was plucked, 0 at the pin and 1 at the roof. */
  at: number;
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Where p is against the line a-b: `t` along it (0 to 1 is on it), `side` off it to the left. */
export function against(p: Point, a: Point, b: Point): { t: number; side: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    t: ((p.x - a.x) * dx + (p.y - a.y) * dy) / (length * length),
    side: ((p.y - a.y) * dx - (p.x - a.x) * dy) / length,
  };
}

/** Did a finger going from p to q pass over the string from a to b? */
export function brushes(p: Point, q: Point, a: Point, b: Point): boolean {
  const s = against(p, a, b).side;
  const e = against(q, a, b).side;
  if (s === e || s * e > 0) return false;
  // where along the string the finger's way meets it
  const k = s / (s - e);
  const { t } = against({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }, a, b);
  return t > 0.04 && t < 0.96;
}

/** A finger at p, on a string it holds: still on it, or has the string slipped off? */
export function hold(pluck: Pluck, p: Point, a: Point, b: Point, now: number): void {
  const { t, side } = against(p, a, b);
  pluck.at = Math.min(0.9, Math.max(0.1, t));
  if (t < 0 || t > 1 || Math.abs(side) > SLIP) {
    release(pluck, Math.max(-SLIP, Math.min(SLIP, side)), now);
  } else pluck.held = p;
}

export function release(pluck: Pluck, side: number, now: number): void {
  pluck.held = null;
  pluck.amp = side;
  pluck.since = now;
}

/** A loose string has stopped moving. */
export const settled = (pluck: Pluck, now: number) =>
  !pluck.held && Math.abs(pluck.amp) * Math.exp(-(now - pluck.since) / DECAY) < STILL;

/** How far the middle of the string is off its rest line now. */
function swing(pluck: Pluck, a: Point, b: Point, now: number): number {
  const t = now - pluck.since;
  // a shorter string sings higher
  const hz = 4 + 300 / Math.max(40, Math.hypot(b.x - a.x, b.y - a.y));
  return pluck.amp * Math.exp(-t / DECAY) * Math.cos(2 * Math.PI * hz * t);
}

/** The string from a to b as a path: straight at rest, kinked round a finger, bowed once loose. */
export function stringPath(
  a: Point,
  b: Point,
  now = 0,
  pluck: Pluck | null = null,
  onAir = false,
): string {
  const at = (p: Point) => `${round(p.x)} ${round(p.y)}`;
  if (pluck?.held) return `M${at(a)}L${at(pluck.held)}L${at(b)}`;
  let h = pluck ? swing(pluck, a, b, now) : 0;
  if (onAir) h += HUM * Math.sin(2 * Math.PI * HUM_HZ * now);
  if (Math.abs(h) < 0.05) return `M${at(a)}L${at(b)}`;
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const t = pluck && !settled(pluck, now) ? pluck.at : 0.5;
  // a quadratic's middle goes half way to its control point, so ask for twice as far
  const control = {
    x: a.x + (b.x - a.x) * t - ((b.y - a.y) / length) * 2 * h,
    y: a.y + (b.y - a.y) * t + ((b.x - a.x) / length) * 2 * h,
  };
  return `M${at(a)}Q${at(control)} ${at(b)}`;
}
