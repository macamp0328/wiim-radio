// Automatic spreading: where each station's pin and chip, and the listener's house, are drawn.
//
// Stations carry their real latitude and longitude and nothing else; nothing is nudged by hand
// (issue #77). Everything here is pure and deterministic: the same places give the same picture,
// whatever order they come in.
//
// The rule, in three steps:
//   1. Pins stand at their real places. Pins that would sit on top of each other (two stations in
//      New York and one in Newark are a single dot at this scale) are fanned a few units apart, each
//      towards its own side.
//   2. Each pin gets a chip on a short leader line. A chip's tap box (40 px) never overlaps another
//      chip's or the Screensaver key, and a chip never covers a pin. Among the free spots, the one
//      chosen is close to its pin, away from the crowd round it, nearer its own city than another,
//      and crosses no leader line. Then chips look again, and trade places where that is better.
//   3. The house stands at the listener's city, moved aside when it would cover a pin, and put at
//      the edge of the map when the city is off it (a VPN). Where a station's line would then
//      strike through it, the chips are placed first and the house finds clear room after them.
//
// The stage (the drawing and what sits on it) is one of two heights, decided by the listener's place
// alone: tall, with room under the country, only when the house is south of it or off the map.

import {
  inOutline,
  MAP_HEIGHT,
  MAP_WIDTH,
  onTheMap,
  type Point,
  project,
  STAGE_HEIGHT,
  STAGE_SHORT,
  toEdge,
} from './geo';

/** How far from its city a round face is far from it, in map units, and what that costs over land. */
const FAR = 34;
const INLAND = 260;
/** A chip's tap box, and the face drawn inside it, in CSS pixels. */
export const CHIP = 40;
export const FACE = 28;
/** Pins closer than this are one dot to the eye: they are a knot, and get fanned. */
export const KNOT = 5;
/** How far a fanned pin stands from the middle of its knot (more in a big knot). */
const FAN = 4;

/**
 * The room things take, in map units. Chips and faces keep their size in CSS pixels while the
 * drawing shrinks and grows with the screen, so on a small phone they take more of the map: every
 * size here is so many pixels times `unit`, the map units in one CSS pixel.
 */
export interface Sizes {
  /** Two chips' middles are this far apart side by side, or that far one over the other. */
  across: number;
  down: number;
  /** The room is an oval, not a box: round faces may sit closer corner to corner. */
  round: boolean;
  /** Half the face. */
  half: number;
  /** A chip's middle keeps this far from every pin, so the face never covers one. */
  pin: number;
  /** And this far from its own: on air it is drawn bigger, and its pin and rings must show. */
  own: number;
  /** A chip's middle keeps this far inside the drawing, so that nothing of it on air is cut. */
  edge: { x: number; top: number; bottom: number };
  /** What a leader line costs for its length: the more, the nearer the chips stay. */
  pull: number;
  unit: number;
}

/**
 * The map's chips. One over the other needs more than the 40 px tap box: the upper one's side hangs
 * 5 px under its face (19 from its middle), and the lower one may be on air, 24 px from its middle
 * to the edge of its ring. The panel's padding (6 px) is room too, so the edge is 24 less 6, and 1 to spare.
 */
export function chipSizes(unit = 1): Sizes {
  return {
    across: CHIP * unit,
    down: (CHIP + 4) * unit,
    round: false,
    half: (FACE / 2) * unit,
    pin: (FACE / 2 + 3) * unit,
    own: 27 * unit,
    edge: { x: 19 * unit, top: 19 * unit, bottom: 32 * unit },
    pull: 1 / 200,
    unit,
  };
}

/**
 * The screensaver's faces: no letters and no side, so they are smaller, round, and pulled hard to
 * their own cities. They grow with a big map and keep their pixels on a small one, as
 * screensaver.css draws them. Under 275 px wide (the smallest phones) their 40 px tap circles may
 * share a rim: kept whole they would push the faces away from their cities.
 */
export function faceSizes(unit = 1): Sizes {
  const px = Math.max(1, unit);
  const room = Math.min(px, 1.25);
  return {
    across: CHIP * room,
    down: (CHIP + 3) * room,
    round: true,
    half: 13.5 * px,
    pin: 16 * px,
    // a small map's face on air is as big as a tap circle allows, so it asks for a little more
    own: 26 * room + 5 * (px - room),
    // The one on air jumps 5 px and wears a 5 px ring; the window's own padding is room too.
    edge: { x: 16 * px, top: 26 * px, bottom: 22 * px },
    pull: 1 / 40,
    unit: room,
  };
}

/** Where a chip's centre may go, on the tall stage at a phone's usual width. */
export const CHIP_AREA = { left: 19, top: 19, right: MAP_WIDTH - 19, bottom: STAGE_HEIGHT - 32 };
/** Where the house's centre may go. */
export const HOUSE_AREA = { left: 24, top: 16, right: MAP_WIDTH - 24, bottom: MAP_HEIGHT - 18 };

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The Screensaver key in its corner, in CSS pixels, as it is on the page: 150 wide and 3 from
 * the stage's left edge, 46 high and 9 from its foot (map.css). It keeps this size while the map
 * shrinks and grows, so in map units it is so many times `unit`.
 */
export const KEY_ROOM = { width: 153, height: 55 };
/** How far the letters of the station on air, the biggest, hang below the room its chip is given. */
const TAG_HANG = 13;
/** The corner it sits in. */
export const KEY_CORNER: Rect = {
  left: 0,
  top: STAGE_HEIGHT - KEY_ROOM.height,
  right: KEY_ROOM.width,
  bottom: STAGE_HEIGHT,
};

/** The height of the stage, and where things may go on it. */
export interface Frame {
  /** The top edge: 0, or above it (less than 0) when the map is given more room. */
  top: number;
  /** The bottom edge. */
  height: number;
  chipArea: Rect;
  houseArea: Rect;
  keyCorner: Rect;
}

export const TALL: Frame = {
  top: 0,
  height: STAGE_HEIGHT,
  chipArea: CHIP_AREA,
  houseArea: HOUSE_AREA,
  keyCorner: KEY_CORNER,
};

export const SHORT: Frame = {
  top: 0,
  height: STAGE_SHORT,
  chipArea: { ...CHIP_AREA, bottom: STAGE_SHORT - 32 },
  houseArea: { ...HOUSE_AREA, bottom: STAGE_SHORT - 32 },
  // Here the key is up beside the country, so chips keep further over it.
  keyCorner: { left: 0, top: STAGE_SHORT - 70, right: KEY_ROOM.width, bottom: STAGE_SHORT },
};

type Place = { lat: number; lon: number } | null;

const known = (place: Place): place is { lat: number; lon: number } =>
  place !== null && Number.isFinite(place.lat) && Number.isFinite(place.lon);

/**
 * Which stage to draw. The strip under the country is kept only for a house that needs it: one off
 * the map, or too far south for the short stage (off the coast, as the sketch draws it).
 */
export function frameFor(listener: Place): Frame {
  if (!known(listener)) return SHORT;
  const real = project(listener.lat, listener.lon);
  return onTheMap(real) && real.y <= SHORT.houseArea.bottom ? SHORT : TALL;
}

/** The same stage with this much more room round the country: two fifths over it, the rest under. */
export function roomier(frame: Frame, extra: number): Frame {
  if (extra <= 0) return frame;
  const top = -Math.round(extra * 0.4);
  const under = Math.round(extra) + top;
  const lower = (r: Rect): Rect => ({ ...r, bottom: r.bottom + under });
  return {
    top,
    height: frame.height + under,
    chipArea: { ...lower(frame.chipArea), top: frame.chipArea.top + top },
    houseArea: frame.houseArea,
    keyCorner: { ...lower(frame.keyCorner), top: frame.keyCorner.top + under },
  };
}

/** Where the middle of a chip of this size may go on a stage. */
export function chipAreaIn(frame: Frame, { edge }: Sizes): Rect {
  return {
    left: edge.x,
    top: frame.top + edge.top,
    right: MAP_WIDTH - edge.x,
    bottom: frame.height - edge.bottom,
  };
}

export interface Site {
  id: string;
  lat: number;
  lon: number;
}

export interface Spot {
  /** The real place, projected (at the edge of the map when it is off it). */
  city: Point;
  /** Where the dot is drawn: the city, or a few units off it in a knot. */
  pin: Point;
  /** The middle of the chip. */
  chip: Point;
  /** Stations sharing a knot have the same number here. */
  knot: number;
}

export interface House extends Point {
  /** The listener's city is not on the drawing: the house stands at the edge, towards it. */
  off: boolean;
  /** The middle of the words by the house, kept inside the drawing. */
  labelX: number;
  /** The words are over the house: under it they would meet the Screensaver key. */
  above: boolean;
  /** Far off on the letter map: an island is drawn under the house, and the words go under that. */
  island: boolean;
  /** The words are level with the house, to one side of it. */
  beside: boolean;
  /** The listener's own place, when the house stands well away from it: a line joins them. */
  from?: Point;
}

export interface Layout {
  spots: Map<string, Spot>;
  /** Null when no place is known for the listener: no house, no route. */
  house: House | null;
  /** The stage's top edge in map units: 0, or less when a crowded map is given more room. */
  top: number;
  /** The stage's height in map units. */
  height: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** A fixed order for anything placed on the map, so the input's order never matters. */
const byPlace = (a: { city: Point; id: string }, b: { city: Point; id: string }) =>
  a.city.x - b.city.x || a.city.y - b.city.y || a.id.localeCompare(b.id, 'en', { numeric: true });

interface Pinned {
  id: string;
  city: Point;
  pin: Point;
  knot: number;
}

/** Step 1: the pins, with knots fanned apart. Returned in the fixed order. */
export function fanPins(sites: readonly Site[], area: Rect = CHIP_AREA): Pinned[] {
  const pinned: Pinned[] = sites
    .map((s) => {
      const city = toEdge(project(s.lat, s.lon), area);
      return { id: s.id, city, pin: city, knot: -1 };
    })
    .sort(byPlace);

  let knots = 0;
  for (const first of pinned) {
    if (first.knot !== -1) continue;
    const members = [first];
    first.knot = knots;
    for (let i = 0; i < members.length; i++) {
      const member = members[i] as Pinned;
      for (const other of pinned) {
        if (other.knot === -1 && distance(member.city, other.city) < KNOT) {
          other.knot = knots;
          members.push(other);
        }
      }
    }
    knots++;
    if (members.length > 1) fan(members);
  }
  return pinned;
}

function fan(members: Pinned[]): void {
  const n = members.length;
  const middle = {
    x: members.reduce((sum, m) => sum + m.city.x, 0) / n,
    y: members.reduce((sum, m) => sum + m.city.y, 0) / n,
  };
  // Each keeps its own side of the middle: a pin fans out towards where it really is.
  const around = members
    .map((m) => ({ m, angle: Math.atan2(m.city.y - middle.y, m.city.x - middle.x) }))
    .sort((a, b) => a.angle - b.angle || byPlace(a.m, b.m));
  const fair = (2 * Math.PI) / n;
  const crowded = around.some((a, i) => {
    const next = around[(i + 1) % n] as { angle: number };
    const gap = (next.angle - a.angle + 2 * Math.PI) % (2 * Math.PI);
    return gap < fair / 2;
  });
  const radius = Math.max(FAN, (n * 6) / (2 * Math.PI));
  const start = around[0]?.angle ?? 0;
  around.forEach(({ m, angle }, i) => {
    const turn = crowded ? start + i * fair : angle;
    m.pin = { x: middle.x + radius * Math.cos(turn), y: middle.y + radius * Math.sin(turn) };
  });
}

// ---- step 2: chips ----

const RADII = [22, 26, 30, 34, 38, 43, 48, 54, 61, 69, 78, 88, 99, 112];
const OFFSETS: readonly Point[] = RADII.flatMap((r) =>
  Array.from({ length: 24 }, (_, i) => {
    const turn = (i * Math.PI) / 12 - Math.PI / 2;
    return { x: r * Math.cos(turn), y: r * Math.sin(turn) };
  }),
);

/** Do two chips take each other's room? */
export function chipsCollide(a: Point, b: Point, sizes: Sizes = chipSizes()): boolean {
  const x = Math.abs(a.x - b.x) / sizes.across;
  const y = Math.abs(a.y - b.y) / sizes.down;
  return sizes.round ? x * x + y * y < 1 : x < 1 && y < 1;
}

const boxHits = (c: Point, half: number, r: Rect) =>
  c.x + half > r.left && c.x - half < r.right && c.y + half > r.top && c.y - half < r.bottom;

function side(a: Point, b: Point, c: Point): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

/** Do the segments a-b and c-d cross? (Touching ends do not count.) */
function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Does the segment a-b cross a side of the rectangle? */
function through(a: Point, b: Point, r: Rect): boolean {
  const nw = { x: r.left, y: r.top };
  const ne = { x: r.right, y: r.top };
  const sw = { x: r.left, y: r.bottom };
  const se = { x: r.right, y: r.bottom };
  return cross(a, b, nw, ne) || cross(a, b, sw, se) || cross(a, b, nw, sw) || cross(a, b, ne, se);
}

/** How near the segment a-b comes to p. */
function nearSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** Does a face this size, its middle there, stand on the country rather than out at sea? */
function ashore(at: Point, half: number): boolean {
  if (inOutline(at)) return true;
  const out = half * 0.6;
  const round = [
    { x: at.x - out, y: at.y },
    { x: at.x + out, y: at.y },
    { x: at.x, y: at.y - out },
    { x: at.x, y: at.y + out },
  ];
  return round.filter(inOutline).length >= 2;
}

/** What a leader line through the house or its words costs (#289): more than any other fault. */
const STRIKE = 500;

/** A spot a chip could take, and how bad it is by itself. */
interface Candidate {
  at: Point;
  alone: number;
}

interface Field {
  sizes: Sizes;
  all: readonly Pinned[];
  area: Rect;
  blocked: readonly Rect[];
  /** The house and its words, which no leader line should run through. */
  keep: readonly Rect[];
  chips: Map<string, Point>;
  /** Judge "over land" by the whole face, not its middle: the second try on a crowded coast. */
  whole: boolean;
  /** For each station, the way out of the crowd round its pin (a unit vector, or zero). */
  out: Map<string, Point>;
  /** For each station, every spot it may ever take, best first. Worked out once. */
  spots: Map<string, readonly Candidate[]>;
  /** `alone` for those spots, so it is not worked out again. */
  scored: Map<string, Map<Point, number>>;
}

/** May this chip stand here at all, whatever the other chips do? */
function open(item: Pinned, at: Point, field: Field): boolean {
  if (at.x < field.area.left || at.x > field.area.right) return false;
  if (at.y < field.area.top || at.y > field.area.bottom) return false;
  if (field.blocked.some((r) => boxHits(at, field.sizes.across / 2, r))) return false;
  return field.all.every((other) => {
    const clear = other.id === item.id ? field.sizes.own : field.sizes.pin;
    return Math.abs(at.x - other.pin.x) >= clear || Math.abs(at.y - other.pin.y) >= clear;
  });
}

/** Is the spot clear of every other chip as they stand now? */
function uncrowded(item: Pinned, at: Point, field: Field): boolean {
  for (const [id, chip] of field.chips) {
    if (id !== item.id && chipsCollide(at, chip, field.sizes)) return false;
  }
  return true;
}

const free = (item: Pinned, at: Point, field: Field) =>
  open(item, at, field) && uncrowded(item, at, field);

/** Are two leader lines too far apart to cross, or for either chip to sit on the other's? */
function apart(a: Point, aPin: Point, b: Point, bPin: Point, room: number): boolean {
  return (
    (a.x > b.x + room && a.x > bPin.x + room && aPin.x > b.x + room && aPin.x > bPin.x + room) ||
    (b.x > a.x + room && b.x > aPin.x + room && bPin.x > a.x + room && bPin.x > aPin.x + room) ||
    (a.y > b.y + room && a.y > bPin.y + room && aPin.y > b.y + room && aPin.y > bPin.y + room) ||
    (b.y > a.y + room && b.y > aPin.y + room && bPin.y > a.y + room && bPin.y > aPin.y + room)
  );
}

/** How bad two leader lines and their chips are together. */
function clash(a: Point, aPin: Point, b: Point, bPin: Point, half: number): number {
  // Most pairs are nowhere near each other: this answers them without the sums below.
  if (apart(a, aPin, b, bPin, half)) return 0;
  return (
    (cross(a, aPin, b, bPin) ? 90 : 0) +
    (nearSegment(b, a, aPin) < half ? 60 : 0) +
    (nearSegment(a, b, bPin) < half ? 60 : 0)
  );
}

/** How bad a free spot is by itself, whatever the other chips do. */
function alone(item: Pinned, at: Point, field: Field): number {
  const length = distance(at, item.pin);
  const out = field.out.get(item.id) as Point;
  const along = length ? ((at.x - item.pin.x) * out.x + (at.y - item.pin.y) * out.y) / length : 0;
  const own = distance(at, item.city);
  let stranger = 0;
  let strangers = 0;
  let mate = 0;
  let onDots = 0;
  for (const other of field.all) {
    if (other.id === item.id) continue;
    // A leader line through somebody else's dot reads as theirs.
    if (other.knot !== item.knot && nearSegment(other.pin, at, item.pin) < 4) onDots += 30;
    const nearer = own - distance(at, other.city);
    if (nearer < -0.5) continue;
    // By how much it reads as somebody else's: a little over is nearly nothing.
    if (other.knot === item.knot) mate = 12;
    else {
      strangers++;
      stranger = Math.max(stranger, 40 + 3 * Math.max(0, nearer));
    }
  }
  // A round face has no letters to say where it is from: far from its city it goes out over the sea,
  // and not over somebody else's state (#195: New York looked like Maine).
  const inland =
    field.sizes.round && own > FAR && ashore(at, field.whole ? field.sizes.half : 0) ? INLAND : 0;
  const strikes = field.keep.some((r) => within(item.pin, r) || through(item.pin, at, r));
  const astray = (strikes ? STRIKE : 0) + stranger + 15 * strangers + mate + onDots + inland;
  // Long leaders cost more than their length: better two chips move a little than one a long way.
  return length + length * length * field.sizes.pull + 10 * (1 - along) + astray;
}

/** What this spot costs against the other chips where they are. */
function clashes(item: Pinned, at: Point, field: Field): number {
  let sum = 0;
  for (const other of field.all) {
    const chip = other.id === item.id ? undefined : field.chips.get(other.id);
    if (chip) sum += clash(at, item.pin, chip, other.pin, field.sizes.half);
  }
  return sum;
}

const aloneAt = (item: Pinned, at: Point, field: Field) =>
  field.scored.get(item.id)?.get(at) ?? alone(item, at, field);

const cost = (item: Pinned, at: Point, field: Field) =>
  aloneAt(item, at, field) + clashes(item, at, field);

function candidates(item: Pinned, field: Field): Candidate[] {
  const { unit } = field.sizes;
  const near = OFFSETS.map((o) => ({
    x: item.pin.x + o.x * unit,
    y: item.pin.y + o.y * unit,
  })).filter((at) => open(item, at, field));
  return near
    .map((at) => ({ at, alone: alone(item, at, field) }))
    .sort((a, b) => a.alone - b.alone);
}

function best(item: Pinned, field: Field, anywhere = false): { at: Point; cost: number } | null {
  let found: { at: Point; cost: number } | null = null;
  for (const c of field.spots.get(item.id) as readonly Candidate[]) {
    // Best first, and a clash only adds: nothing further down can beat what is found.
    if (found && c.alone >= found.cost) break;
    if (!uncrowded(item, c.at, field)) continue;
    const full = c.alone + clashes(item, c.at, field);
    if (!found || full < found.cost - 1e-9) found = { at: c.at, cost: full };
  }
  if (!found && anywhere) {
    // A very crowded corner: nothing near the pin is left, so look over the whole map.
    for (let y = field.area.top; y <= field.area.bottom; y += 8) {
      for (let x = field.area.left; x <= field.area.right; x += 8) {
        const at = { x, y };
        if (!free(item, at, field)) continue;
        const full = cost(item, at, field);
        if (!found || full < found.cost - 1e-9) found = { at, cost: full };
      }
    }
  }
  return found;
}

/** Trade the chips of two stations when both may stand there and the pair comes out better. */
function swap(a: Pinned, b: Pinned, field: Field): boolean {
  const atA = field.chips.get(a.id) as Point;
  const atB = field.chips.get(b.id) as Point;
  const { half } = field.sizes;
  const before = cost(a, atA, field) + cost(b, atB, field) - clash(atA, a.pin, atB, b.pin, half);
  field.chips.set(a.id, atB);
  field.chips.set(b.id, atA);
  if (free(a, atB, field) && free(b, atA, field)) {
    const after = cost(a, atB, field) + cost(b, atA, field) - clash(atB, a.pin, atA, b.pin, half);
    if (after < before - 0.5) return true;
  }
  field.chips.set(a.id, atA);
  field.chips.set(b.id, atB);
  return false;
}

/** The way from the middle of the pins near this one to this one. */
function outward(item: Pinned, all: readonly Pinned[]): Point {
  const near = all.filter((o) => distance(o.pin, item.pin) < 90);
  const dx = item.pin.x - near.reduce((sum, o) => sum + o.pin.x, 0) / near.length;
  const dy = item.pin.y - near.reduce((sum, o) => sum + o.pin.y, 0) / near.length;
  const length = Math.hypot(dx, dy);
  return length > 0.5 ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
}

/** What the chips are worth each by itself. One standing where it may not costs a great deal. */
function standing(field: Field): number {
  let sum = 0;
  for (const item of field.all) {
    const at = field.chips.get(item.id) as Point;
    const open = field.scored.get(item.id)?.has(at) ?? false;
    sum += (open ? uncrowded(item, at, field) : free(item, at, field))
      ? aloneAt(item, at, field)
      : 1e6;
  }
  return sum;
}

/** The clashes these chips take part in, every pair once. */
function tangle(these: readonly Pinned[], field: Field): number {
  let sum = 0;
  const counted = new Set<Pinned>();
  for (const item of these) {
    counted.add(item);
    const at = field.chips.get(item.id) as Point;
    for (const other of field.all) {
      if (counted.has(other)) continue;
      sum += clash(at, item.pin, field.chips.get(other.id) as Point, other.pin, field.sizes.half);
    }
  }
  return sum;
}

/** How bad a whole picture is. */
const total = (field: Field) => standing(field) + tangle(field.all, field);

/**
 * Give one chip a spot it would like although others are standing there, and let those find
 * somewhere else. Kept only when the whole picture comes out better.
 */
function evict(item: Pinned, field: Field): boolean {
  const wanted = (field.spots.get(item.id) as readonly Candidate[]).slice(0, 24);
  const worth = standing(field);
  const kept = new Map(field.chips);
  for (const { at } of wanted) {
    const inTheWay = field.all.filter(
      (o) => o.id !== item.id && chipsCollide(at, field.chips.get(o.id) as Point, field.sizes),
    );
    // With nothing in the way, choosing again has already seen this spot.
    if (inTheWay.length === 0 || inTheWay.length > 2) continue;
    // Only these move, so only their clashes can change: no need to weigh the whole map again.
    const moved = [item, ...inTheWay];
    const before = worth + tangle(moved, field);
    for (const other of inTheWay) field.chips.delete(other.id);
    field.chips.set(item.id, at);
    for (const other of inTheWay) {
      const again = best(other, field);
      if (again) field.chips.set(other.id, again.at);
    }
    const all = field.chips.size === field.all.length;
    if (all && standing(field) + tangle(moved, field) < before - 0.5) return true;
    field.chips = new Map(kept);
  }
  return false;
}

/** Each chip looks again, and pairs trade places, until nothing improves. */
function improve(order: readonly Pinned[], field: Field): void {
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (const item of order) {
      const now = field.chips.get(item.id) as Point;
      const better = best(item, field);
      if (better && better.cost < (free(item, now, field) ? cost(item, now, field) : 1e9) - 0.5) {
        field.chips.set(item.id, better.at);
        moved = true;
      }
    }
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        if (swap(order[i] as Pinned, order[j] as Pinned, field)) moved = true;
      }
    }
    for (const item of order) {
      if (evict(item, field)) moved = true;
    }
    if (!moved) break;
  }
}

/** Step 2: a chip for every pin. */
function placeChips(
  all: readonly Pinned[],
  area: Rect,
  blocked: readonly Rect[],
  sizes: Sizes,
  whole = false,
  keep: readonly Rect[] = [],
): Map<string, Point> {
  const shared: Field = {
    keep,
    whole,
    sizes,
    all,
    area,
    blocked,
    chips: new Map(),
    out: new Map(all.map((item) => [item.id, outward(item, all)])),
    spots: new Map(),
    scored: new Map(),
  };
  for (const item of all) {
    const spots = candidates(item, shared);
    shared.spots.set(item.id, spots);
    shared.scored.set(item.id, new Map(spots.map((c) => [c.at, c.alone])));
  }
  const crowd = (item: Pinned) => all.filter((o) => distance(o.pin, item.pin) < 45).length;
  // Which chips choose first changes what is left for the others, so try a few fixed orders
  // (the most hemmed-in first, then across the country each way) and keep the best picture.
  const orders: ((a: Pinned, b: Pinned) => number)[] = [
    (a, b) => crowd(b) - crowd(a) || byPlace(a, b),
    byPlace,
    (a, b) => byPlace(b, a),
    (a, b) => a.pin.y - b.pin.y || byPlace(a, b),
  ];
  let found: { chips: Map<string, Point>; total: number } | null = null;
  for (const by of orders) {
    const field: Field = { ...shared, chips: new Map() };
    const order = [...all].sort(by);
    for (const item of order) {
      // With more stations than the map has room for, the chip stays on its pin's side of the box.
      field.chips.set(item.id, best(item, field, true)?.at ?? toEdge(item.pin, area));
    }
    improve(order, field);
    const sum = total(field);
    if (!found || sum < found.total - 1e-9) found = { chips: field.chips, total: sum };
  }
  return found?.chips ?? new Map();
}

// ---- step 3: the house ----

/** Half the island under a house that is far off (the map's own drawing). */
const ISLAND = 24;

/** Is the sea all round a house here, for its island? */
const atSea = ({ x, y }: Point) =>
  [-ISLAND, -ISLAND / 2, 0, ISLAND / 2, ISLAND].every(
    (dx) => !inOutline({ x: x + dx, y: y + 12 }) && !inOutline({ x: x + dx, y: y + 18 }),
  );

/** The icon keeps this far from a pin. */
export const HOUSE_CLEAR = 17;
/** Half the width of the words under the house, roughly, so they stay on the drawing. */
const LABEL_HALF = { on: 46, off: 30, island: 46 };
/** The most letters of a city's name that fit under an island. */
export const ISLAND_LETTERS = 14;
/** Half the width of "Your house" as it is drawn, for telling whether it meets the key. */
export const WORDS_HALF = 32;

/** The room the words take, `half` to each side of their middle. */
export function wordsRect(house: House, half: number): Rect {
  const top = house.y + (house.beside ? -7 : house.above ? -27 : house.island ? 18 : 14);
  return { left: house.labelX - half, top, right: house.labelX + half, bottom: top + 16 };
}

/**
 * The room the key takes on this stage: at least the stage's own corner, and the whole key where it
 * takes more of a small map. `unit` 0 is a picture with no key (the screensaver's).
 */
function keyRect({ keyCorner }: Frame, unit: number): Rect {
  return {
    ...keyCorner,
    top: Math.min(keyCorner.top, keyCorner.bottom - (KEY_ROOM.height + TAG_HANG) * unit),
    right: Math.max(keyCorner.right, KEY_ROOM.width * unit),
  };
}

export function placeHouse(
  listener: Place,
  pins: readonly Point[],
  frame: Frame = TALL,
  unit = 1,
): House | null {
  if (!known(listener)) return null;
  const real = project(listener.lat, listener.lon);
  const off = !onTheMap(real);
  const area = frame.houseArea;
  const open = (p: Point) =>
    p.x >= area.left &&
    p.x <= area.right &&
    p.y >= area.top &&
    p.y <= area.bottom &&
    !(unit > 0 && boxHits(p, 14, keyRect(frame, unit))) &&
    !(unit > 0 && off && !atSea(p)) &&
    pins.every((pin) => distance(pin, p) >= HOUSE_CLEAR);
  let at = toEdge(real, area);
  if (!open(at)) {
    // The nearest open spot, trying below first: a house hangs under its city.
    const turns = [90, 60, 120, 30, 150, 0, 180, -30, 210, -60, 240, -90];
    search: for (let r = 8; r < 260; r += 4) {
      for (const turn of turns) {
        const p = {
          x: at.x + r * Math.cos((turn * Math.PI) / 180),
          y: at.y + r * Math.sin((turn * Math.PI) / 180),
        };
        if (open(p)) {
          at = p;
          break search;
        }
      }
    }
  }
  const island = off && unit > 0;
  const half = island ? LABEL_HALF.island : off ? LABEL_HALF.off : LABEL_HALF.on;
  const house = {
    island,
    x: at.x,
    y: at.y,
    off,
    labelX: Math.max(half, Math.min(MAP_WIDTH - half, at.x)),
    above: false,
    beside: false,
  };
  // On the tall stage the words have the strip to themselves. On the short one the key is beside
  // the country, so near it they go over the house, or failing that a little to the right.
  const inTheWay = () => {
    const words = wordsRect(house, island ? half : WORDS_HALF);
    return (
      unit > 0 &&
      words.left < KEY_ROOM.width * unit &&
      words.bottom > frame.height - KEY_ROOM.height * unit
    );
  };
  if (inTheWay()) {
    house.above = frame.height < STAGE_HEIGHT;
    if (inTheWay()) house.labelX = KEY_ROOM.width * unit + (island ? half : WORDS_HALF);
  }
  return house;
}

/** The room the house's own drawing takes. */
export const houseBody = ({ x, y }: Point): Rect => ({
  left: x - 12,
  top: y - 11,
  right: x + 12,
  bottom: y + 13,
});

const overlap = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const within = (p: Point, r: Rect) =>
  p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;

/**
 * How many strings (from a pin straight to the roof, useStrings.ts) cross the words. A string may
 * touch the house, being tied to it; the words are what must be clear (#289).
 */
export function stringsOnWords(house: House, pins: readonly Point[]): number {
  const words = wordsRect(house, house.island ? LABEL_HALF.island : WORDS_HALF);
  const roof = roofOf(house);
  return pins.filter((pin) => within(pin, words) || through(pin, roof, words)).length;
}

/** What a string over the words costs: the house may move about this far to clear one. */
const OVER_WORDS = 45;

/** Does any station's line run through the house or its words? */
function struck(house: House, pinned: readonly Pinned[], chips: Map<string, Point>): boolean {
  const rooms = [houseBody(house), wordsRect(house, WORDS_HALF)];
  return pinned.some(({ id, pin }) => {
    const chip = chips.get(id) as Point;
    return rooms.some((r) => within(pin, r) || within(chip, r) || through(pin, chip, r));
  });
}

/** Where the words may be, and what each choice costs: under the house is how it is drawn. */
const SIDES = [
  { dx: 0, above: false, beside: false, cost: 0 },
  { dx: 1, above: false, beside: true, cost: 12 },
  { dx: -1, above: false, beside: true, cost: 12 },
  // the route comes down into the roof, through words that stand over it
  { dx: 0, above: true, beside: false, cost: 40 },
];
/**
 * How far from the listener a house may stand, in map units; within NEAR it is still their part of
 * the country, and further than that a house on land costs more than one at sea.
 */
const REACH = 90;
const NEAR = 24;
/** An island only shows which side you are on, so it may go further along the shore. */
const REACH_ISLAND = 140;
const INLAND_HOUSE = 60;
/** What it costs the words to be hemmed in by a face. */
const CROWDED = 30;
/** From the middle of the house to the middle of words beside it. */
const BESIDE = 14 + WORDS_HALF;
/** And beside an island, past its shore. */
const BESIDE_ISLAND = ISLAND + 4 + LABEL_HALF.island;

/**
 * The house placed after the faces: the spot nearest the listener where the house and its words
 * stand clear of every face, pin and line. It may be further out to sea than the place itself; the
 * route leads there. Null when there is no such spot.
 */
function houseAfter(
  house: House,
  real: Point,
  pinned: readonly Pinned[],
  chips: Map<string, Point>,
  frame: Frame,
  sizes: Sizes,
  keys: readonly Rect[],
): House | null {
  const area = frame.houseArea;
  const want = toEdge(real, area);
  const faces = [...chips.values()];
  const clear = (h: House) => {
    if (h.island && !atSea(h)) return false;
    const words = wordsRect(h, WORDS_HALF);
    if (words.left < 0 || words.right > MAP_WIDTH) return false;
    if (words.top < frame.top || words.bottom > frame.height) return false;
    if (pinned.some(({ pin }) => distance(pin, h) < HOUSE_CLEAR)) return false;
    if (h.from && (within(h.from, words) || through(h.from, h, words))) return false;
    // A chip's unseen tap box stays off them too, on the narrowest phone (the faces may brush).
    const rooms = sizes.round ? [houseBody(h), words] : houseRects(h);
    const reach = sizes.round ? sizes.half : sizes.across / 2;
    return rooms.every(
      (r) => !faces.some((c) => boxHits(c, reach, r)) && !keys.some((k) => overlap(k, r)),
    );
  };
  // Better a little further than a face's number or hat on the words.
  const crowded = (h: House) => {
    const words = wordsRect(h, WORDS_HALF);
    const margin = {
      left: words.left - sizes.half * 0.3,
      top: words.top - sizes.half * 0.6,
      right: words.right + sizes.half * 0.3,
      bottom: words.bottom + sizes.half * 0.8,
    };
    // a number hangs on the house from a face over it or to its upper left
    const body = houseBody(h);
    const roof = { ...body, left: body.left - sizes.half * 0.6, top: body.top - sizes.half * 0.6 };
    return faces.some((c) => boxHits(c, sizes.half, margin) || boxHits(c, sizes.half, roof));
  };
  const pins = sizes.round ? [] : pinned.map((p) => p.pin);
  let found: { house: House; cost: number } | null = null;
  const span = (low: number, high: number, mid: number) => ({
    from: Math.max(low, Math.round(mid - REACH)),
    to: Math.min(high, mid + REACH),
  });
  const across = span(area.left, area.right, want.x);
  const down = span(area.top, area.bottom, want.y);
  for (let y = down.from; y <= down.to; y += 4) {
    for (let x = across.from; x <= across.to; x += 4) {
      let far = distance({ x, y }, want);
      if (far > REACH) continue;
      // well away from the listener, only the sea does not say they live somewhere else
      if (far > NEAR && inOutline({ x, y })) far += INLAND_HOUSE;
      // north of the country is no sea either: there it reads as Canada
      far += Math.max(0, want.y - y - NEAR);
      const moved = distance({ x, y }, want) > NEAR;
      const reach = house.island ? LABEL_HALF.island : WORDS_HALF;
      for (const side of SIDES) {
        const cost = far + side.cost;
        if (found && cost >= found.cost) continue;
        const at = {
          ...house,
          x,
          y,
          labelX: x + side.dx * (house.island ? BESIDE_ISLAND : BESIDE),
          above: side.above,
          beside: side.beside,
          // Off the map, `want` is only the edge nearest them: not their place to mark.
          from: moved && !house.off ? want : undefined,
        };
        if (!side.beside) at.labelX = Math.max(reach, Math.min(MAP_WIDTH - reach, x));
        if (!clear(at) || struck(at, pinned, chips)) continue;
        const full = cost + (crowded(at) ? CROWDED : 0) + OVER_WORDS * stringsOnWords(at, pins);
        if (!found || full < found.cost) found = { house: at, cost: full };
      }
    }
  }
  return found?.house ?? null;
}

/**
 * Where a house could stand with its words whole and no pin near, whatever the faces do: the best
 * few, each well apart from the last. For a coast so full that no room is left after the faces.
 */
function asides(
  house: House,
  real: Point,
  pinned: readonly Pinned[],
  frame: Frame,
  keys: readonly Rect[],
): House[] {
  const area = frame.houseArea;
  const want = toEdge(real, area);
  // Only the letter map has a key, and strings.
  const pins = keys.length ? pinned.map((p) => p.pin) : [];
  const rooms: { house: House; cost: number }[] = [];
  for (let y = area.top; y <= area.bottom; y += 6) {
    for (let x = area.left; x <= area.right; x += 6) {
      const far = distance({ x, y }, want);
      if (far > (house.island ? REACH_ISLAND : REACH) || (far > NEAR && inOutline({ x, y })))
        continue;
      const reach = house.island ? LABEL_HALF.island : WORDS_HALF;
      for (const side of SIDES) {
        const at: House = {
          ...house,
          x,
          y,
          labelX: side.beside
            ? x + side.dx * (house.island ? BESIDE_ISLAND : BESIDE)
            : Math.max(reach, Math.min(MAP_WIDTH - reach, x)),
          above: side.above,
          beside: side.beside,
          from: far > NEAR && !house.off ? want : undefined,
        };
        if (at.island && !atSea(at)) continue;
        const words = wordsRect(at, WORDS_HALF);
        if (words.left < 0 || words.right > MAP_WIDTH) continue;
        if (words.top < frame.top || words.bottom > frame.height) continue;
        if (pinned.some(({ pin }) => distance(pin, at) < HOUSE_CLEAR || within(pin, words)))
          continue;
        if (at.from && (within(at.from, words) || through(at.from, at, words))) continue;
        if (keys.some((k) => overlap(k, words) || overlap(k, houseBody(at)))) continue;
        const north = Math.max(0, want.y - y - NEAR);
        const over = OVER_WORDS * stringsOnWords(at, pins);
        rooms.push({ house: at, cost: far + side.cost + north + over });
      }
    }
  }
  rooms.sort((a, b) => a.cost - b.cost);
  const few: House[] = [];
  for (const { house: room } of rooms) {
    if (few.length === 6) break;
    // an island is not where anybody is, so its rooms may be further apart
    const apart = house.island ? 36 : 14;
    if (few.every((h) => distance(h, room) >= apart || h.beside !== room.beside)) few.push(room);
  }
  return few;
}

/** How much further a chip's 40 px tap box reaches on a 320 px phone, in map units. */
const REACH_AT_320 = 6;

/**
 * The room the house and its words take, so chips keep clear of them. The words keep extra room,
 * so a chip's unseen tap box does not lie on them on the narrowest phone either.
 */
function houseRects(house: House): Rect[] {
  const half = house.island ? LABEL_HALF.island : house.off ? LABEL_HALF.off : LABEL_HALF.on;
  const words = wordsRect(house, half);
  const wide = house.island ? ISLAND : 15;
  return [
    {
      left: house.x - wide,
      top: house.y - 11,
      right: house.x + wide,
      bottom: house.y + (house.island ? 19 : 14),
    },
    {
      left: words.left,
      top: words.top - REACH_AT_320,
      right: words.right,
      bottom: words.bottom + REACH_AT_320,
    },
  ];
}

/** How much taller a crowded stage may get, in map units. Seventeen need it only on the smallest phones. */
const EXTRA_ROOM = [0, 24, 48, 72, 96, 120, 144];

/**
 * The whole picture, from the stations' places, the listener's, and how much room a chip takes.
 * When the chips do not all fit (many stations on a very small phone) the stage gets taller.
 * `spare` is room the screen has to give it anyway, in map units.
 */
export function layOut(
  sites: readonly Site[],
  listener: { lat: number; lon: number } | null,
  sizes: Sizes = chipSizes(),
  spare = 0,
): Layout {
  let picture: Layout | null = null;
  for (const extra of EXTRA_ROOM) {
    picture = layOutOn(roomier(frameFor(listener), Math.max(extra, spare)), sites, listener, sizes);
    if (allApart(picture, sizes)) break;
  }
  return picture as Layout;
}

function allApart({ spots }: Layout, sizes: Sizes): boolean {
  const chips = [...spots.values()].map((s) => s.chip);
  return chips.every((a, i) => chips.slice(i + 1).every((b) => !chipsCollide(a, b, sizes)));
}

function layOutOn(
  frame: Frame,
  sites: readonly Site[],
  listener: { lat: number; lon: number } | null,
  sizes: Sizes,
): Layout {
  const area = chipAreaIn(frame, sizes);
  const pinned = fanPins(sites, frame.chipArea);
  const house = placeHouse(
    listener,
    pinned.map((p) => p.pin),
    frame,
    sizes.round ? 0 : sizes.unit,
  );
  // The screensaver has no key.
  const key = sizes.round ? [] : [keyRect(frame, sizes.unit)];
  const blocked = [...key, ...(house ? houseRects(house) : [])];
  const keep = house && !sizes.round ? [houseBody(house), wordsRect(house, WORDS_HALF)] : [];
  let chips = placeChips(pinned, area, blocked, sizes, false, keep);
  let home = house;
  // A house placed first can hold the only sea a crowded coast's faces have, and their lines then
  // strike through it (#195: New York). Then the faces choose first, and the house after them.
  const strung = sizes.round ? [] : pinned.map((p) => p.pin);
  if (listener && house && (struck(house, pinned, chips) || stringsOnWords(house, strung))) {
    const real = project(listener.lat, listener.lon);
    const want = toEdge(real, frame.houseArea);
    /** How bad a place for the house is: strings on its words, then how far it stands. */
    const badness = (h: House) => OVER_WORDS * stringsOnWords(h, strung) + distance(h, want);
    // Hold the best clear rooms for the house one at a time, and let the chips go round.
    const held = () => {
      for (const room of asides(house, real, pinned, frame, key)) {
        const rooms = houseRects(room);
        const round = placeChips(pinned, area, [...key, ...rooms], sizes, sizes.round, [
          houseBody(room),
          wordsRect(room, WORDS_HALF),
        ]);
        if (!struck(room, pinned, round)) return { home: room, chips: round };
      }
      return null;
    };
    if (sizes.round) {
      // The screensaver's faces choose first, and the house finds room after them. A house placed
      // first can hold the only sea a crowded coast's faces have (#195: New York).
      const free = placeChips(pinned, area, [], sizes, true);
      // With no clear room among those, the first picture may still hold a house a little aside, or
      // one with its words on another side (Boston, with six stations down the coast).
      for (const faces of [free, chips]) {
        const after = houseAfter(house, real, pinned, faces, frame, sizes, key);
        if (!after) continue;
        home = after;
        chips = faces;
        break;
      }
      const round = struck(home as House, pinned, chips) ? held() : null;
      if (round) ({ home, chips } = round);
    } else {
      // Another side for the words, or a small step, with the chips as they are.
      const aside = houseAfter(house, real, pinned, chips, frame, sizes, key);
      const settled = aside && !aside.from && !stringsOnWords(aside, strung);
      // Else moving the chips may keep the house nearer its place, or clear more strings.
      const round = settled ? null : held();
      if (round && (!aside || badness(round.home) < badness(aside))) ({ home, chips } = round);
      else if (aside) home = aside;
    }
  }
  return {
    spots: new Map(
      pinned.map((p) => [
        p.id,
        { city: p.city, pin: p.pin, chip: chips.get(p.id) as Point, knot: p.knot },
      ]),
    ),
    house: home,
    top: frame.top,
    height: frame.height - frame.top,
  };
}

/** Where the strings are tied: the top of the roof. */
export const roofOf = ({ x, y }: Point): Point => ({ x, y: y - 7 });

/** The route from a station's pin to the house: down out of the city, then into the roof. */
export function routePath(pin: Point, house: Point): string {
  const bend = Math.min(1, distance(pin, house) / 120);
  const n = (v: number) => Math.round(v * 10) / 10;
  return `M${n(pin.x)} ${n(pin.y)}C${n(pin.x)} ${n(pin.y + 40 * bend)} ${n(house.x)} ${n(house.y - 36 * bend)} ${n(house.x)} ${n(house.y)}`;
}
