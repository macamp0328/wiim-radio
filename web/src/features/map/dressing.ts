/**
 * Where each station's letters and listener number sit by its face (#365), so that a name can always
 * be read: no tag or number lies on another, and both keep off a neighbour's eyes and mouth where there
 * is room. They are drawn over
 * every face and hat (map.css); here they step aside from each other. A tag moves along, a number
 * takes another of the places round its face. The stations themselves never move for it.
 * Everything is in CSS pixels.
 */
import { ems } from '../keys/what';
import type { Box } from './counts';

/** The faces as map.css draws them, a little bigger than the room atlas.ts gives each. */
export const FACE = 32;
export const PLAYING_FACE = 46;

export interface Chip {
  id: string;
  /** The middle of its face. */
  x: number;
  y: number;
  /** On air or being tuned in: drawn bigger. */
  big: boolean;
  /** Its letters. */
  mark: string;
  /** The number it shows, or null for none. */
  count: number | null;
}

export interface Dress {
  /** The tag, along from the middle. */
  shift: number;
  /** The number's corner, from the face's middle; null with no number. */
  number: { x: number; y: number } | null;
}

/** The tag's letters are this size (--type-key-small), with its padding and border round them. */
const LETTERS = 13;
const AROUND = 7;
const TAG_HIGH = 15;
const NUMBER_HIGH = 15;

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const box = (left: number, top: number, wide: number, high: number): Box => ({
  left,
  top,
  right: left + wide,
  bottom: top + high,
});

/** Kept between two things, so that a guess a pixel out covers nothing. */
const AIR = 1;

const airy = (b: Box): Box =>
  box(b.left - AIR, b.top - AIR, b.right - b.left + 2 * AIR, b.bottom - b.top + 2 * AIR);

const faceOf = (c: Chip) => (c.big ? PLAYING_FACE : FACE);

export function tagBox(c: Chip, shift: number): Box {
  const wide = Math.ceil(ems(c.mark) * LETTERS) + AROUND;
  return box(c.x + shift - wide / 2, c.y + faceOf(c) / 2 - 5, wide, TAG_HIGH);
}

/** Where a head has its eyes and mouth. */
export function eyesBox(c: Chip): Box {
  const s = faceOf(c) / FACE;
  return box(c.x - 10 * s, c.y - 7 * s, 20 * s, 17 * s);
}

export const numberWide = (count: number) => Math.max(15, 7 + 6 * String(count).length);

/**
 * The places a number may take, the best first: beside the face at the height of its middle, then a
 * little higher, lower, nearer or further, and at last over the head.
 */
function places(c: Chip, count: number): { x: number; y: number; far: number }[] {
  const half = faceOf(c) / 2;
  const wide = numberWide(count);
  const all: { x: number; y: number; far: number }[] = [];
  for (let y = -half - 10; y <= 14; y += 2) {
    for (let out = -10; out <= 10; out += 2) {
      const dx = half - 1 + out;
      const far = Math.abs(y + 8) + Math.abs(out);
      all.push({ x: dx, y, far }, { x: -dx - wide, y, far: far + 0.5 });
    }
  }
  for (let x = -10; x <= 10; x += 2) {
    for (let y = -half - 17; y <= -half - 11; y += 2) all.push({ x: x - wide / 2, y, far: 30 });
    // and under its own name
    for (let y = half + 11; y <= half + 15; y += 2) all.push({ x: x - wide / 2, y, far: 40 });
  }
  return all.sort((a, b) => a.far - b.far);
}

/** How far a tag may step along, the least first. */
const STEPS = [0, -2, 2, -4, 4, -6, 6, -8, 8, -10, 10, -12, 12];

/** `room` is where a tag or a number may be; `blocked` is what else they keep off. */
export function dress(
  chips: readonly Chip[],
  room: Box,
  blocked: readonly Box[] = [],
): Map<string, Dress> {
  const outside = (b: Box) => (b.right - b.left) * (b.bottom - b.top) - overlap(b, room);
  const eyes = chips.map((c) => ({ id: c.id, box: eyesBox(c) }));
  const tags = new Map(chips.map((c) => [c.id, { shift: 0, box: tagBox(c, 0) }]));
  const numbers = new Map<string, Box>();
  // The big face's tag stays where it is and the others step round it; three times round, so that
  // each knows where the ones after it went.
  const small = chips.filter((c) => !c.big);
  const settleTags = () => {
    for (const c of [...small, ...small]) {
      const cost = (shift: number) => {
        const b = airy(tagBox(c, shift));
        let sum = 4 * outside(tagBox(c, shift)) + Math.abs(shift) / 10;
        for (const [id, t] of tags) if (id !== c.id) sum += 10 * overlap(b, t.box);
        for (const e of eyes) if (e.id !== c.id) sum += 10 * overlap(b, e.box);
        for (const k of blocked) sum += 10 * overlap(b, k);
        // Its own number too: where that has nowhere else to go, the tag makes way (#444).
        for (const n of numbers.values()) sum += 10 * overlap(b, n);
        return sum;
      };
      let shift = 0;
      let least = cost(0);
      for (const step of STEPS) {
        // STEPS goes outwards, so nothing further on can beat a clear spot
        if (least <= Math.abs(step) / 10) break;
        const now = cost(step);
        if (now < least) [shift, least] = [step, now];
      }
      tags.set(c.id, { shift, box: tagBox(c, shift) });
    }
  };

  const faces = chips.map((c) => {
    const half = faceOf(c) / 2;
    return { id: c.id, box: box(c.x - half, c.y - half, 2 * half, 2 * half) };
  });
  const spots = new Map<string, { x: number; y: number; far: number }>();
  const counted = chips.filter((c) => c.count !== null);
  const settleNumbers = () => {
    for (const c of [...counted, ...counted]) {
      const count = c.count as number;
      const at = places(c, count);
      const drawn = (p: { x: number; y: number }) =>
        box(c.x + p.x, c.y + p.y, numberWide(count), NUMBER_HIGH);
      const cost = (p: (typeof at)[number]) => {
        const b = airy(drawn(p));
        // What cannot be read: a name, a number, anyone's eyes and mouth.
        let hard = outside(drawn(p));
        for (const t of tags.values()) hard += overlap(b, t.box);
        for (const e of eyes) hard += overlap(b, e.box);
        for (const [id, n] of numbers) if (id !== c.id) hard += overlap(b, n);
        for (const k of blocked) hard += overlap(b, k);
        // And what is better left clear: the rest of the neighbours' faces.
        let soft = 0;
        for (const f of faces) if (f.id !== c.id) soft += overlap(b, f.box);
        return 100 * hard + soft + 4 * p.far;
      };
      // `places` gives at least one.
      let best = at[0] as (typeof at)[number];
      let least = Number.POSITIVE_INFINITY;
      for (const p of at) {
        // a place costs at least its distance and `at` is nearest first: stop looking
        if (4 * p.far >= least) break;
        const now = cost(p);
        if (now < least) [best, least] = [p, now];
      }
      spots.set(c.id, best);
      numbers.set(c.id, drawn(best));
    }
  };
  let settled = '';
  for (let round = 0; round < 5; round++) {
    settleTags();
    settleNumbers();
    const now = JSON.stringify([...tags.values(), ...numbers.values()]);
    if (now === settled) break;
    settled = now;
  }

  return new Map(
    chips.map((c) => [
      c.id,
      { shift: tags.get(c.id)?.shift ?? 0, number: spots.get(c.id) ?? null },
    ]),
  );
}
