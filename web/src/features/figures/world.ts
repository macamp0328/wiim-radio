// The deck as a place to be: the ledges a creature can stand on, in two depths. It is read off the
// page as it is drawn. Nothing on the deck is changed, but that a key gives a little under a landing.

export interface Point {
  x: number;
  y: number;
}

/** In front of everything, or behind the station keys, where only a head shows in the gaps. */
export type Depth = 'front' | 'behind';

/** Where it is drawn: over the page, or among the keys, where it goes with them as they scroll. */
export type Layer = Depth | 'tray';
export const layerOf = (p: Platform): Layer => (p.kind === 'key' ? 'tray' : p.depth);

export interface Ledge {
  x1: number;
  x2: number;
  y: number;
}

export interface Platform {
  id: string;
  depth: Depth;
  kind: 'key' | 'behind' | 'rim' | 'strip' | 'bottom';
  /** The row of station keys it belongs to. */
  row?: number;
  /** A station key, which gives under a landing. */
  key?: HTMLElement;
  /** Where its top is now, in window pixels, or null when it is out of sight. Asked each time. */
  look(): Ledge | null;
  /** The same for one that has gone out of sight with its key, or half: what stands on it is still there. */
  lies(): Ledge | null;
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

/** One jump, at size 1. */
const REACH = { across: 120, rise: 170 };
/** A strip shorter than this is folded: there is no room on it. */
const STRIP_ROOM = 60;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const LIVE = '.stkey[data-playing="true"], .stkey[data-tuning="true"]';

const inTray = (tray: Element, y: number) => {
  const box = tray.getBoundingClientRect();
  return y > box.top + 36 && y < box.bottom - 6;
};

/** Station keys that show whole, with a figure's room over them. */
export function wholeKeys(tray: Element): HTMLElement[] {
  const box = tray.getBoundingClientRect();
  return [...tray.querySelectorAll<HTMLElement>('.stkey')].filter((key) => {
    const r = key.getBoundingClientRect();
    return r.top > box.top + 40 && r.bottom < box.bottom;
  });
}

/** A span of an element's top edge, `left` and `right` in from its ends. */
function edge(el: Element, left: number, right: number, down: number) {
  const r = el.getBoundingClientRect();
  const x1 = r.left + left;
  const x2 = r.right - right;
  return r.width > 0 && x2 > x1 ? { x1, x2, y: r.top + down } : null;
}

export function platforms(): Platform[] {
  const tray = document.querySelector('.keys-grid');
  if (!tray) return [];
  const all: Platform[] = [];
  const rows: { top: number; keys: HTMLElement[] }[] = [];
  for (const key of tray.querySelectorAll<HTMLElement>('.stkey')) {
    // Where it sits in the list, scrolled or not, so that a row keeps its number.
    const top = key.getBoundingClientRect().top + tray.scrollTop;
    let row = rows.find((r) => Math.abs(r.top - top) < 40);
    if (!row) {
      row = { top, keys: [] };
      rows.push(row);
    }
    row.keys.push(key);
    // The corners with a tree or a listener number are left clear.
    const left = key.querySelector('.stkey-tree') ? 40 : 12;
    const right = key.querySelector('.stkey-count') ? 30 : 12;
    all.push({
      id: `k${key.dataset.station}`,
      depth: 'front',
      kind: 'key',
      row: rows.indexOf(row),
      key,
      look: () =>
        inTray(tray, key.getBoundingClientRect().top) ? edge(key, left, right, 2) : null,
      lies: () => edge(key, left, right, 2),
    });
  }
  rows.forEach(({ keys }, row) => {
    const lies = () => {
      const first = keys[0]?.getBoundingClientRect();
      const last = keys[keys.length - 1]?.getBoundingClientRect();
      if (!first?.width || !last) return null;
      // The feet are hidden by the keys, and the head stands in the gap over them.
      return { x1: first.left + 14, x2: last.right - 14, y: Math.min(first.top, last.top) + 16 };
    };
    all.push({
      id: `behind${row}`,
      depth: 'behind',
      kind: 'behind',
      row,
      look: () => {
        const at = lies();
        return at && inTray(tray, at.y - 16) ? at : null;
      },
      lies,
    });
  });
  const flat = (
    id: string,
    kind: Platform['kind'],
    el: Element | null,
    [left, right, down]: [number, number, number],
    room = 0,
  ) => {
    if (!el) return;
    const look = () =>
      el.getBoundingClientRect().height > room ? edge(el, left, right, down) : null;
    all.push({ id, depth: 'front', kind, look, lies: look });
  };
  flat('rim', 'rim', document.querySelector('[data-slot="keys"]'), [160, 70, 4]);
  flat('strip', 'strip', document.querySelector('.shell-strip .strip'), [18, 18, 4], STRIP_ROOM);
  // Never Stop: nothing is ever over it.
  document.querySelectorAll('.bottom-keys .key:not(.bk-stop)').forEach((el, i) => {
    flat(el.matches('.bk-last10') ? 'last10' : `bk${i}`, 'bottom', el, [12, 12, 2]);
  });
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
  if (a.depth === 'behind' || b.depth === 'behind') return a.row === b.row;
  const gap = Math.max(0, to.x1 - from.x2, from.x1 - to.x2);
  if (gap > REACH.across * s || Math.abs(from.y - to.y) > REACH.rise * s) return false;
  const x = clamp((to.x1 + to.x2) / 2, from.x1, from.x2);
  return clearOfStop({ x, y: from.y }, { x: clamp(x, to.x1, to.x2), y: to.y });
}
