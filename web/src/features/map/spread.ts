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
//      the edge of the map when the city is off it (a VPN).
//
// The stage (the drawing and what sits on it) is one of two heights, decided by the listener's place
// alone: tall, with room under the country, only when the house is south of it or off the map.

import {
  MAP_HEIGHT,
  MAP_WIDTH,
  onTheMap,
  type Point,
  project,
  STAGE_HEIGHT,
  STAGE_SHORT,
  toEdge,
} from './geo';

/** A chip's tap box, and the face drawn inside it. */
export const CHIP = 40;
export const FACE = 28;
/** Pins closer than this are one dot to the eye: they are a knot, and get fanned. */
export const KNOT = 5;
/** How far a fanned pin stands from the middle of its knot (more in a big knot). */
const FAN = 4;
/** A chip's centre keeps this far from every pin, so the face never covers one. */
const PIN_CLEAR = FACE / 2 + 3;
/** And this far from its own: the playing chip is drawn bigger, and its pin and rings must show. */
const OWN_CLEAR = 24;
/** Where a chip's centre may go. */
export const CHIP_AREA = { left: 16, top: 14, right: MAP_WIDTH - 17, bottom: STAGE_HEIGHT - 32 };
/** Where the house's centre may go. */
export const HOUSE_AREA = { left: 24, top: 16, right: MAP_WIDTH - 24, bottom: MAP_HEIGHT - 18 };

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The corner the pink Screensaver key sits in. */
export const KEY_CORNER: Rect = {
  left: 0,
  top: STAGE_HEIGHT - 50,
  right: 112,
  bottom: STAGE_HEIGHT,
};

/** The height of the stage, and where things may go on it. */
export interface Frame {
  height: number;
  chipArea: Rect;
  houseArea: Rect;
  keyCorner: Rect;
}

export const TALL: Frame = {
  height: STAGE_HEIGHT,
  chipArea: CHIP_AREA,
  houseArea: HOUSE_AREA,
  keyCorner: KEY_CORNER,
};

/**
 * The Screensaver key itself on a 320 px phone, in map units. It keeps its size in CSS pixels while
 * the map shrinks, so this is the most of the stage it ever takes.
 */
export const KEY_AT_320 = { width: 127, height: 64 };

export const SHORT: Frame = {
  height: STAGE_SHORT,
  chipArea: { ...CHIP_AREA, bottom: STAGE_SHORT - 32 },
  houseArea: { ...HOUSE_AREA, bottom: STAGE_SHORT - 32 },
  // Here the key is up beside the country, so chips keep clear of it at its biggest.
  keyCorner: {
    left: 0,
    top: STAGE_SHORT - KEY_AT_320.height - 6,
    right: KEY_AT_320.width + 7,
    bottom: STAGE_SHORT,
  },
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
}

export interface Layout {
  spots: Map<string, Spot>;
  /** Null when no place is known for the listener: no house, no route. */
  house: House | null;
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

/** Do two chips' tap boxes overlap? */
export const chipsCollide = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < CHIP && Math.abs(a.y - b.y) < CHIP;

const boxHits = (c: Point, half: number, r: Rect) =>
  c.x + half > r.left && c.x - half < r.right && c.y + half > r.top && c.y - half < r.bottom;

function side(a: Point, b: Point, c: Point): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

/** Do the segments a-b and c-d cross? (Touching ends do not count.) */
function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** How near the segment a-b comes to p. */
function nearSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** A spot a chip could take, and how bad it is by itself. */
interface Candidate {
  at: Point;
  alone: number;
}

interface Field {
  all: readonly Pinned[];
  area: Rect;
  blocked: readonly Rect[];
  chips: Map<string, Point>;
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
  if (field.blocked.some((r) => boxHits(at, CHIP / 2, r))) return false;
  return field.all.every((other) => {
    const clear = other.id === item.id ? OWN_CLEAR : PIN_CLEAR;
    return Math.abs(at.x - other.pin.x) >= clear || Math.abs(at.y - other.pin.y) >= clear;
  });
}

/** Is the spot clear of every other chip as they stand now? */
function uncrowded(item: Pinned, at: Point, field: Field): boolean {
  for (const [id, chip] of field.chips) {
    if (id !== item.id && chipsCollide(at, chip)) return false;
  }
  return true;
}

const free = (item: Pinned, at: Point, field: Field) =>
  open(item, at, field) && uncrowded(item, at, field);

/** Are two leader lines too far apart to cross, or for either chip to sit on the other's? */
function apart(a: Point, aPin: Point, b: Point, bPin: Point): boolean {
  const room = FACE / 2;
  return (
    (a.x > b.x + room && a.x > bPin.x + room && aPin.x > b.x + room && aPin.x > bPin.x + room) ||
    (b.x > a.x + room && b.x > aPin.x + room && bPin.x > a.x + room && bPin.x > aPin.x + room) ||
    (a.y > b.y + room && a.y > bPin.y + room && aPin.y > b.y + room && aPin.y > bPin.y + room) ||
    (b.y > a.y + room && b.y > aPin.y + room && bPin.y > a.y + room && bPin.y > aPin.y + room)
  );
}

/** How bad two leader lines and their chips are together. */
function clash(a: Point, aPin: Point, b: Point, bPin: Point): number {
  // Most pairs are nowhere near each other: this answers them without the sums below.
  if (apart(a, aPin, b, bPin)) return 0;
  return (
    (cross(a, aPin, b, bPin) ? 90 : 0) +
    (nearSegment(b, a, aPin) < FACE / 2 ? 60 : 0) +
    (nearSegment(a, b, bPin) < FACE / 2 ? 60 : 0)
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
  // Long leaders cost more than their length: better two chips move a little than one a long way.
  const astray = stranger + 15 * strangers + mate + onDots;
  return length + (length * length) / 200 + 10 * (1 - along) + astray;
}

/** What this spot costs against the other chips where they are. */
function clashes(item: Pinned, at: Point, field: Field): number {
  let sum = 0;
  for (const other of field.all) {
    const chip = other.id === item.id ? undefined : field.chips.get(other.id);
    if (chip) sum += clash(at, item.pin, chip, other.pin);
  }
  return sum;
}

const aloneAt = (item: Pinned, at: Point, field: Field) =>
  field.scored.get(item.id)?.get(at) ?? alone(item, at, field);

const cost = (item: Pinned, at: Point, field: Field) =>
  aloneAt(item, at, field) + clashes(item, at, field);

function candidates(item: Pinned, field: Field): Candidate[] {
  const near = OFFSETS.map((o) => ({ x: item.pin.x + o.x, y: item.pin.y + o.y })).filter((at) =>
    open(item, at, field),
  );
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
  const before = cost(a, atA, field) + cost(b, atB, field) - clash(atA, a.pin, atB, b.pin);
  field.chips.set(a.id, atB);
  field.chips.set(b.id, atA);
  if (free(a, atB, field) && free(b, atA, field)) {
    const after = cost(a, atB, field) + cost(b, atA, field) - clash(atB, a.pin, atA, b.pin);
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
      sum += clash(at, item.pin, field.chips.get(other.id) as Point, other.pin);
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
      (o) => o.id !== item.id && chipsCollide(at, field.chips.get(o.id) as Point),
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
): Map<string, Point> {
  const shared: Field = {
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

/** The icon keeps this far from a pin. */
export const HOUSE_CLEAR = 17;
/** Half the width of the words under the house, roughly, so they stay on the drawing. */
const LABEL_HALF = { on: 46, off: 30 };
/** Half the width of "Your house" as it is drawn, for telling whether it meets the key. */
export const WORDS_HALF = 32;

/** The room the words take, `half` to each side of their middle. */
export function wordsRect(house: House, half: number): Rect {
  const top = house.above ? house.y - 27 : house.y + 14;
  return { left: house.labelX - half, top, right: house.labelX + half, bottom: top + 16 };
}

const meetsKey = (r: Rect, height: number) =>
  r.left < KEY_AT_320.width && r.bottom > height - KEY_AT_320.height;

export function placeHouse(
  listener: Place,
  pins: readonly Point[],
  frame: Frame = TALL,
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
    !boxHits(p, 14, frame.keyCorner) &&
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
  const half = off ? LABEL_HALF.off : LABEL_HALF.on;
  const house = {
    x: at.x,
    y: at.y,
    off,
    labelX: Math.max(half, Math.min(MAP_WIDTH - half, at.x)),
    above: false,
  };
  // On the tall stage the words have the strip to themselves. On the short one the key is beside
  // the country, so near it they go over the house, or failing that a little to the right.
  if (frame.height === SHORT.height && meetsKey(wordsRect(house, WORDS_HALF), frame.height)) {
    house.above = true;
    if (meetsKey(wordsRect(house, WORDS_HALF), frame.height)) {
      house.labelX = KEY_AT_320.width + WORDS_HALF;
    }
  }
  return house;
}

/** How much further a chip's 40 px tap box reaches on a 320 px phone, in map units. */
const REACH_AT_320 = 6;

/**
 * The room the house and its words take, so chips keep clear of them. The words keep extra room,
 * so a chip's unseen tap box does not lie on them on the narrowest phone either.
 */
function houseRects(house: House): Rect[] {
  const words = wordsRect(house, house.off ? LABEL_HALF.off : LABEL_HALF.on);
  return [
    { left: house.x - 15, top: house.y - 11, right: house.x + 15, bottom: house.y + 14 },
    {
      left: words.left,
      top: words.top - REACH_AT_320,
      right: words.right,
      bottom: words.bottom + REACH_AT_320,
    },
  ];
}

/** The whole picture, from the stations' places and the listener's. */
export function layOut(
  sites: readonly Site[],
  listener: { lat: number; lon: number } | null,
): Layout {
  const frame = frameFor(listener);
  const pinned = fanPins(sites, frame.chipArea);
  const house = placeHouse(
    listener,
    pinned.map((p) => p.pin),
    frame,
  );
  const blocked = house ? [frame.keyCorner, ...houseRects(house)] : [frame.keyCorner];
  const chips = placeChips(pinned, frame.chipArea, blocked);
  return {
    spots: new Map(
      pinned.map((p) => [
        p.id,
        { city: p.city, pin: p.pin, chip: chips.get(p.id) as Point, knot: p.knot },
      ]),
    ),
    house,
    height: frame.height,
  };
}

/** The route from a station's pin to the house: down out of the city, then into the roof. */
export function routePath(pin: Point, house: Point): string {
  const bend = Math.min(1, distance(pin, house) / 120);
  const n = (v: number) => Math.round(v * 10) / 10;
  return `M${n(pin.x)} ${n(pin.y)}C${n(pin.x)} ${n(pin.y + 40 * bend)} ${n(house.x)} ${n(house.y - 36 * bend)} ${n(house.x)} ${n(house.y)}`;
}
