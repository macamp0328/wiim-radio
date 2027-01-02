// The way a bike takes by itself: straight on, or round the Great Lakes, the Gulf and the bit of Canada in
// between. The turns are places on the ground, so the way is the same whoever is on the map.
import { far } from './near';
import { type Spot, spotOf } from './places';
import type { LandBy } from './trip';

/** Where a way round the water turns. */
const CORNERS: readonly Spot[] = (
  [
    [41.2, -87.0], // under Lake Michigan
    [40.8, -82.5], // under Lake Erie
    [41.8, -79.2], // and at its eastern end
    [42.8, -76.0], // under Lake Ontario
    [43.9, -73.5], // Lake Champlain
    [44.5, -88.6], // Green Bay
    [45.5, -84.6], // the Straits of Mackinac, from the south
    [46.3, -85.6], // and over them
    [46.4, -90.5], // under Lake Superior
    [31.0, -83.6], // round the Gulf
  ] as const
).map(([lat, lon]) => spotOf(lat, lon));

/** It plans its way no further than this (km) from land: nearer than it may go, for it cuts a corner. */
const CLOSE = 25;
/** Except at either end, where the bike may stand in a bay already. */
const ENDS = 50;
/** Every so many kilometres it looks where it is. */
const STEP = 45;

function clear(a: Spot, b: Spot, landBy: LandBy, offshore: number): boolean {
  const long = far(a, b);
  const steps = Math.ceil(long / STEP);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const most = Math.min(t, 1 - t) * long < ENDS ? offshore : CLOSE;
    if (!landBy(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, most)) return false;
  }
  return true;
}

/** The places to turn at on the shortest way that is land, or a bay no wider than it may cross. Null: no such way. */
export function wayRound(from: Spot, to: Spot, landBy: LandBy, offshore: number): Spot[] | null {
  const spots = [from, ...CORNERS, to];
  const end = spots.length - 1;
  const long = spots.map((_, i) => (i ? Number.POSITIVE_INFINITY : 0));
  const before = spots.map(() => 0);
  const open = new Set(spots.keys());
  const whole = (i: number) => (long[i] as number) + far(spots[i] as Spot, to);
  while (open.size) {
    // Whoever promises the shortest way in all: what lies behind the bike is hardly asked about.
    const i = [...open].reduce((a, b) => (whole(b) < whole(a) ? b : a));
    open.delete(i);
    if (long[i] === Number.POSITIVE_INFINITY) return null;
    if (i === end) break;
    // The end first: straight on is the shortest there is, and then nothing else needs asking.
    for (const j of [...open].reverse()) {
      const way = (long[i] as number) + far(spots[i] as Spot, spots[j] as Spot);
      if (way >= (long[j] as number) || way + far(spots[j] as Spot, to) >= (long[end] as number))
        continue;
      if (!clear(spots[i] as Spot, spots[j] as Spot, landBy, offshore)) continue;
      long[j] = way;
      before[j] = i;
    }
  }
  const turns: Spot[] = [];
  for (let i = before[end] as number; i; i = before[i] as number) turns.unshift(spots[i] as Spot);
  return turns;
}
