// Where a loiterer may walk: the tops of the station keys that show, a ledge to each row, and the top
// of the open strip. Nothing near the bottom keys, so Stop is never under a figure.
import type { Point } from './actor';

export interface Spot {
  x1: number;
  x2: number;
  /** Asked each time: a key that goes down or comes up takes its walker along. */
  readonly y: number;
}

export interface Row {
  y: number;
  spots: Spot[];
}

/** Where the top edge of a key is now, a key held down being lower. */
export function topOf(key: Element): Point {
  const r = key.getBoundingClientRect();
  return { x: r.left, y: r.top + 2 };
}

/** Station keys whose top has a figure's room over it and that show whole. */
export function wholeKeys(tray: Element): HTMLElement[] {
  const box = tray.getBoundingClientRect();
  return [...tray.querySelectorAll<HTMLElement>('.stkey')].filter((key) => {
    const r = key.getBoundingClientRect();
    return r.top > box.top + 40 && r.bottom < box.bottom;
  });
}

/** `but`: the key someone else is using. The corners with a tree or a listener number are left clear. */
export function ledges(tray: Element, strip: Element | null, but: Element | null): Row[] {
  const box = tray.getBoundingClientRect();
  const rows: Row[] = [];
  for (const key of tray.querySelectorAll('.stkey')) {
    const at = topOf(key);
    if (at.y < box.top + 8 || at.y > box.bottom - 8) continue;
    let row = rows.find((r) => Math.abs(r.y - at.y) < 30);
    if (!row) {
      row = { y: at.y, spots: [] };
      rows.push(row);
    }
    if (key === but) continue;
    const width = key.getBoundingClientRect().width;
    const left = key.querySelector('.stkey-tree') ? 40 : 12;
    const right = key.querySelector('.stkey-count') ? 30 : 12;
    row.spots.push({
      x1: at.x + left,
      x2: at.x + Math.max(left, width - right),
      get y() {
        return topOf(key).y;
      },
    });
  }
  const r = strip?.getBoundingClientRect();
  if (r && r.height > 60) {
    rows.push({ y: r.top + 3, spots: [{ x1: r.left + 16, x2: r.right - 16, y: r.top + 3 }] });
  }
  return rows.filter((row) => row.spots.length > 0).sort((a, b) => a.y - b.y);
}
