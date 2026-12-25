// The map both the signal map and the screensaver are drawn on: how a latitude and longitude become
// a point in the country's own box (country.ts), and whether a point is on the drawing or on land.
import { ALBERS, COUNTRY_HIGH, COUNTRY_WIDE, SHORE } from './country';

export interface Point {
  x: number;
  y: number;
}

/** Kilometres to the country's units (the Earth's radius is 6371 km). */
export const KM = ALBERS.k / 6371;

const RAD = Math.PI / 180;

/** Where a place in or near the country falls on it. For places far away use `placeOn`. */
export function project(lat: number, lon: number): Point {
  const r = Math.sqrt(ALBERS.c - 2 * ALBERS.n * Math.sin(lat * RAD)) / ALBERS.n;
  const turn = ALBERS.n * (lon + 96) * RAD;
  return {
    x: (r * Math.sin(turn) - ALBERS.x0) * ALBERS.k,
    y: (r * Math.cos(turn) - ALBERS.r0 - ALBERS.y0) * ALBERS.k,
  };
}

/** How far past the country's own box a place is still drawn where it is. */
const MARGIN = 30;

export function onTheMap(p: Point): boolean {
  return p.x >= 0 && p.x <= COUNTRY_WIDE && p.y >= -MARGIN && p.y <= COUNTRY_HIGH + MARGIN;
}

export type Side = 'west' | 'east' | 'north' | 'south';

/**
 * Where a place is drawn. A place off the drawing goes to the edge on its side (`off`), the short way
 * round from the middle of the country: Tokyo to the west and London to the east.
 */
export function placeOn(lat: number, lon: number): { at: Point; off: Side | null } {
  const east = ((((lon + 96 + 180) % 360) + 360) % 360) - 180;
  // Past this the projection bends places round to the wrong side.
  if (Math.abs(east) < 60 && lat > 0) {
    const at = project(lat, lon);
    if (onTheMap(at)) return { at, off: null };
  }
  const half = { x: COUNTRY_WIDE / 2, y: COUNTRY_HIGH / 2 };
  const way = { x: east, y: (38 - lat) * 1.3 };
  const across = way.x === 0 ? Number.POSITIVE_INFINITY : half.x / Math.abs(way.x);
  const down = way.y === 0 ? Number.POSITIVE_INFINITY : half.y / Math.abs(way.y);
  const reach = Math.min(across, down);
  const off = across <= down ? (way.x < 0 ? 'west' : 'east') : way.y < 0 ? 'north' : 'south';
  return { at: { x: half.x + way.x * reach, y: half.y + way.y * reach }, off };
}

/**
 * Where the island of a listener off the map lies: open water on their side, clear of the country. South
 * of California, east of Florida, in the Gulf, or over the northern border.
 */
export const ISLANDS: Record<Side, Point> = {
  west: { x: 95, y: 570 },
  east: { x: 945, y: 590 },
  south: { x: 725, y: 605 },
  north: { x: 470, y: -70 },
};

const shore: readonly Point[] = SHORE.split(' ').map((pair) => {
  const [x = 0, y = 0] = pair.split(',').map(Number);
  return { x, y };
});

/** True on the mainland (ray casting on its shore, good to about 15 miles). */
export function onLand(p: Point): boolean {
  let inside = false;
  let b = shore[shore.length - 1] as Point;
  for (const a of shore) {
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
    b = a;
  }
  return inside;
}

const side = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Do the lines a-b and c-d cross? */
export const cross = (a: Point, b: Point, c: Point, d: Point): boolean =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** How far a point is from the line a-b. */
export function fromLine(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const at = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - a.x - at * dx, p.y - a.y - at * dy);
}
