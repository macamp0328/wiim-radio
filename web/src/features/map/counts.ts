/**
 * Which side of its chip or face each listener number hangs on (#278). On the map it sits beside the
 * face, over its letters' tag and under its hat; on the screensaver at a bottom corner. The right one,
 * unless a neighbour, a Santa hat, the edge or the
 * Screensaver key is in the way there and less so on the left. Everything is in CSS pixels, and a
 * guess is enough: it only chooses between two places.
 */
export interface Marker {
  id: string;
  /** The middle of the chip or face. */
  x: number;
  y: number;
  /** Half its width. */
  half: number;
  hat: boolean;
  /** Where its bubble starts, right of and under the middle, when not by the corner (round faces). */
  in?: number;
  /** The number it shows, or null for none. */
  count: number | null;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Side = 'left' | 'right';

/** The bubble: how high, and how far inside the face's side it starts on the map. */
const HIGH = 14;
const IN = 1;

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** The map's tag of letters, under its face. */
const TAG = 9;

const face = ({ x, y, half, in: at }: Marker): Box => ({
  left: x - half,
  top: y - half,
  right: x + half,
  // and the letters under a map's face, or the shadow under a round one
  bottom: y + half + (at === undefined ? TAG : 4),
});

const hat = ({ x, y, half }: Marker): Box => ({
  left: x - half - 2,
  top: y - half * 2.2,
  right: x + half + 2,
  bottom: y - half + 4,
});

function bubble({ x, y, half, in: at }: Marker, count: number, side: Side): Box {
  const wide = Math.max(15, 8 + 5.5 * String(count).length);
  const dx = at ?? half - IN;
  const left = side === 'right' ? x + dx : x - dx - wide;
  // Beside the map's face, level with its middle: clear of the hat above and the letters below.
  const top = y + (at ?? -8);
  return { left, top, right: left + wide, bottom: top + HIGH };
}

/** `room` is where a bubble may be; `blocked` is what else it should keep off. */
export function countSides(
  markers: readonly Marker[],
  room: Box,
  blocked: readonly Box[] = [],
): Map<string, Side> {
  // What a number must not cover, and the hats' generous boxes, which it may clip.
  const solid: Box[] = [...blocked, ...markers.map(face)];
  const soft = markers.filter((m) => m.hat).map(hat);
  const sides = new Map<string, Side>();
  const bubbles = new Map<string, Box>();
  // Twice round: the second time each number knows where the ones after it went.
  for (const m of [...markers, ...markers]) {
    const { count } = m;
    if (count === null) continue;
    const own = face(m);
    const cost = (side: Side) => {
      const b = bubble(m, count, side);
      const outside = (b.right - b.left) * HIGH - overlap(b, room);
      // Its own chip and hat do not count against it: it hangs on the one, under the other.
      const mine = 3 * overlap(b, own) + (m.hat ? overlap(b, hat(m)) : 0);
      let sum = 4 * outside - mine;
      for (const t of soft) sum += overlap(b, t);
      // A number on a face or on another number cannot be read, so those count for more.
      for (const t of solid) sum += 3 * overlap(b, t);
      for (const [id, other] of bubbles) if (id !== m.id) sum += 3 * overlap(b, other);
      return sum;
    };
    const side: Side = cost('left') < cost('right') - 1 ? 'left' : 'right';
    sides.set(m.id, side);
    bubbles.set(m.id, bubble(m, count, side));
  }
  return sides;
}
