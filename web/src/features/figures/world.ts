// The deck as a place to be: the ledges a creature can stand on. It is read off the page as it is drawn.
// Nothing on the deck is changed, but that a key gives a little under a landing.

export interface Point {
  x: number;
  y: number;
}

/** Where it is drawn: over the page, or among the keys, where it goes with them as they scroll. */
export type Layer = 'front' | 'tray';
export const layerOf = (p: Platform): Layer => (p.kind === 'key' ? 'tray' : 'front');

export interface Ledge {
  x1: number;
  x2: number;
  y: number;
}

export interface Platform {
  id: string;
  kind: 'key' | 'strip';
  /** A station key, which gives under a landing. */
  key?: HTMLElement;
  /** Where its top is now, in window pixels, or null when it is out of sight. Asked each time. */
  look(): Ledge | null;
  /** The same for one that has gone out of sight with its key, or half: what stands on it is still there. */
  lies(): Ledge | null;
  /** The part of it where legs can hang down over nothing that is there to be read. */
  seat(): Ledge | null;
}

export interface World {
  platforms(): Platform[];
  host(layer: Layer): HTMLElement;
  /** Something is playing or tuning in. */
  live(): boolean;
  /** The platform of the station that plays. */
  playing(): string | null;
  /** Reduce motion: they stand and sit, and nothing moves. */
  still: boolean;
}

/**
 * Feet are this far under a ledge's upper edge: past its 3 px of outline and on the lit face, over the
 * logo (8 px down) and the letters (14). What is behind a ledge is cut off at the edge itself.
 */
export const DEEP = 5;
/** The room over a key before the key above it. Under the one that is down it is 12 px, and a head
    there would be in its words; everywhere else it is 24 or more. */
const HEADROOM = 20;
/** The tray's foot lies in the shade (keys.css): a ledge there is no place to be seen. */
const SHADE = 34;

/** One jump, at size 1. */
const REACH = { across: 120, rise: 170 };
/** A strip shorter than this is folded: there is no room on it. */
export const STRIP_ROOM = 60;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const LIVE = '.stkey[data-playing="true"], .stkey[data-tuning="true"]';

const inTray = (tray: Element, y: number) => {
  const box = tray.getBoundingClientRect();
  return y > box.top + 36 && y < box.bottom - SHADE;
};

/** A span of an element's top edge, `left` and `right` in from its ends. */
function edge(el: Element, left: number, right: number): Ledge | null {
  const r = el.getBoundingClientRect();
  const x1 = r.left + left;
  const x2 = r.right - right;
  return r.width > 0 && x2 > x1 ? { x1, x2, y: r.top + DEEP } : null;
}

export function platforms(): Platform[] {
  const tray = document.querySelector('.keys-grid');
  if (!tray) return [];
  const all: Platform[] = [];
  const keys = [...tray.querySelectorAll<HTMLElement>('.stkey')];
  /** The room over a key, up to the one above it in its column. */
  const room = (key: HTMLElement) => {
    const r = key.getBoundingClientRect();
    let least = Number.POSITIVE_INFINITY;
    for (const other of keys) {
      const o = other.getBoundingClientRect();
      if (other !== key && o.top < r.top && o.left < r.right && o.right > r.left)
        least = Math.min(least, r.top - o.bottom);
    }
    return least;
  };
  for (const key of keys) {
    // The corners with a tree or a listener number are left clear.
    const left = key.querySelector('.stkey-tree') ? 40 : 14;
    const right = key.querySelector('.stkey-count') ? 30 : 14;
    all.push({
      id: `k${key.dataset.station}`,
      kind: 'key',
      key,
      look: () =>
        inTray(tray, key.getBoundingClientRect().top) && room(key) >= HEADROOM
          ? edge(key, left, right)
          : null,
      lies: () => edge(key, left, right),
      seat: () => edge(key, 44, right), // beside the logo
    });
  }
  const strip = document.querySelector('.shell-strip .strip');
  if (strip) {
    const open = () => strip.getBoundingClientRect().height > STRIP_ROOM;
    const look = () => (open() ? edge(strip, 22, 22) : null);
    all.push({
      id: 'strip',
      kind: 'strip',
      look,
      lies: look,
      // Over the station's name: right of the cover, left of the plate with the bitrate.
      seat: () => {
        const at = look();
        const from = strip.querySelector('.strip-body')?.getBoundingClientRect();
        const to = strip.querySelector('.strip-plate')?.getBoundingClientRect();
        if (!at) return null;
        const x1 = from?.width ? Math.max(at.x1, from.left + 10) : at.x1;
        const x2 = to?.width ? Math.min(at.x2, to.left - 14) : at.x2;
        return x2 > x1 ? { x1, x2, y: at.y } : null;
      },
    });
  }
  return all.filter((p) => p.look());
}

/** Whether a move from `a` to `b`, with the arc of a jump over it, stays clear of every Stop key. */
export function clearOfStop(a: Point, b: Point): boolean {
  const box = {
    left: Math.min(a.x, b.x) - 16,
    right: Math.max(a.x, b.x) + 16,
    top: Math.min(a.y, b.y) - 60,
    bottom: Math.max(a.y, b.y),
  };
  return [...document.querySelectorAll('.bk-stop')].every((stop) => {
    const r = stop.getBoundingClientRect();
    if (r.width === 0) return true;
    return r.left >= box.right || r.right <= box.left || r.top >= box.bottom || r.bottom <= box.top;
  });
}

/** Whether one move takes a creature from one platform to the other. */
export function near(a: Platform, b: Platform, s: number): boolean {
  const from = a.look();
  const to = b.look();
  if (!from || !to || a.id === b.id) return false;
  const gap = Math.max(0, to.x1 - from.x2, from.x1 - to.x2);
  if (gap > REACH.across * s || Math.abs(from.y - to.y) > REACH.rise * s) return false;
  const x = clamp((to.x1 + to.x2) / 2, from.x1, from.x2);
  return clearOfStop({ x, y: from.y }, { x: clamp(x, to.x1, to.x2), y: to.y });
}
