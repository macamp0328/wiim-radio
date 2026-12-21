// The flat map the signal map is drawn on: how a latitude and longitude become a point, and the
// country's outline.
//
// Both come from the project's own sketch of screen G (docs/design/source/phone.dc.html): the
// outline is that drawing's hand-simplified path, and the scale is read from its station pins. No
// map data set is used, and nothing is fetched.

export interface Point {
  x: number;
  y: number;
}

/** The size of the drawing, in its own units (CSS pixels on a 390 px phone). */
export const MAP_WIDTH = 344;
export const MAP_HEIGHT = 240;
/** The drawing with the strip under it where a house off the south coast and its words go. */
export const STAGE_HEIGHT = 262;
/** The drawing without that strip, for when the house is on the country or there is none. */
export const STAGE_SHORT = 222;

/** Degrees of longitude and latitude to map units, plate carree around 100 W, 30 N. */
const ORIGIN = { x: 148.2, y: 148.7, lon: -100, lat: 30 };
const PER_DEGREE = { x: 5.61, y: 7.21 };

/**
 * Where a place falls on the drawing. It may be far outside it. The longitude is taken the short
 * way round from the middle of the country, so Tokyo is off to the west and London to the east.
 */
export function project(lat: number, lon: number): Point {
  const east = ((((lon - ORIGIN.lon + 180) % 360) + 360) % 360) - 180;
  return {
    x: ORIGIN.x + east * PER_DEGREE.x,
    y: ORIGIN.y - (lat - ORIGIN.lat) * PER_DEGREE.y,
  };
}

export function onTheMap(p: Point): boolean {
  return p.x >= 0 && p.x <= MAP_WIDTH && p.y >= 0 && p.y <= MAP_HEIGHT;
}

/**
 * The point itself when it is inside `box`, else where the straight line from the middle of the map
 * to the point leaves `box`: a place off the drawing is shown at the edge, in its own direction.
 */
export function toEdge(
  p: Point,
  box: { left: number; top: number; right: number; bottom: number },
): Point {
  if (p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom) return p;
  const from = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
  const dx = p.x - from.x;
  const dy = p.y - from.y;
  const reach = Math.min(
    dx === 0 ? 1 : (dx > 0 ? box.right - from.x : box.left - from.x) / dx,
    dy === 0 ? 1 : (dy > 0 ? box.bottom - from.y : box.top - from.y) / dy,
  );
  return { x: from.x + dx * reach, y: from.y + dy * reach };
}

// The coast and the borders, clockwise from the north-west corner, as x y pairs.
const COAST = [
  9.7, 15.9, 20.3, 11.6, 175.1, 11.6, 178.5, 13.8, 204.2, 20.3, 218.3, 28.9, 234.5, 29.6, 240.7, 34,
  246.3, 38.3, 246.9, 54.9, 242.9, 60.7, 245.2, 65, 265.9, 56.3, 265.9, 52.7, 281.1, 50.6, 288.4,
  40.5, 308, 40.5, 314.7, 31.1, 320.9, 23.2, 327.6, 23.9, 328.7, 35.4, 333.2, 41.9, 323.1, 45.5,
  315.3, 50.6, 312.5, 57.1, 316.4, 63.6, 308.5, 65.7, 294.5, 72.2, 294, 78.7, 288.9, 84.5, 285.5,
  91, 282.7, 98.9, 285, 111.2, 277.1, 115.5, 271.5, 120.6, 264.2, 126.3, 255.3, 134.3, 252.5, 145.8,
  257.5, 160.3, 260.3, 172.5, 258.1, 183.3, 253.6, 183.3, 250.2, 176.1, 245.2, 164.6, 244.6, 154.5,
  237.9, 148, 230, 150.9, 219.9, 145.8, 210.4, 146.5, 207.6, 155.2, 201.4, 154.5, 194.2, 151.6,
  182.9, 150.9, 175.6, 155.2, 163.9, 166, 163.9, 178.3, 152.7, 174, 146.5, 161, 140.3, 150.2, 133,
  150.9, 130.2, 155.9, 122.9, 151.6, 111.7, 135.7, 102.2, 135.7, 102.2, 139.3, 85.9, 139.3, 65.2,
  130.7, 52.3, 130.7, 45, 121.3, 33.2, 116.2, 25.4, 101.1, 22, 92.4, 14.7, 80.9, 11.9, 73.7, 13,
  62.1, 10.8, 56.3, 13.6, 43.4, 13.6, 31.8,
];

export const OUTLINE: readonly Point[] = Array.from({ length: COAST.length / 2 }, (_, i) => ({
  x: COAST[2 * i] as number,
  y: COAST[2 * i + 1] as number,
}));

export const OUTLINE_PATH = `M${OUTLINE.map((p) => `${p.x} ${p.y}`).join(' L')}Z`;

/** Lake Michigan, the one hole worth drawing. */
export const LAKE = { cx: 221.1, cy: 49.1, rx: 5, ry: 13 };

/** The faint grid: a meridian every ten degrees, a parallel every five. */
export const MERIDIANS = [-120, -110, -100, -90, -80, -70].map((lon) => project(30, lon).x);
export const PARALLELS = [30, 35, 40, 45].map((lat) => project(lat, -100).y);

/** True when the point is inside the outline (ray casting). */
export function inOutline(p: Point): boolean {
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const a = OUTLINE[i] as Point;
    const b = OUTLINE[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}
