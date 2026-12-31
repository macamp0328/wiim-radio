// Where the letter comes out, read off the deck as it is drawn, and how tall it may be there.

/**
 * `upright`: out of the top of the strip, over the keys. `wide`: out of the foot of the column, over the
 * Guide. `side` (a phone on its side): the same, over the strip too until that has something to say.
 */
export type Layout = 'upright' | 'side' | 'wide';

/** The room over the paper, for whoever stands on its edge. */
const OVER = 44;
/** The paper goes on this far behind what it comes out of (welcome.css, `.welcome-sheet`). */
export const BEHIND = 14;
/**
 * However small the phone, this much of the letter shows: the headline, the whole correction and the way
 * out. A line less once a station plays: the strip is taller then, and the keys are to show too.
 */
const LEAST = { quiet: 266, live: 240 };
/** From the top of the page, for the creature's head: a phone on its side has no more to give. */
const HEAD_ROOM = 36;

export interface Mouth {
  left: number;
  top: number;
  width: number;
  height: number;
  /** The tallest the paper may be. */
  most: number;
}

const box = (el: Element | null) => el?.getBoundingClientRect() ?? null;

/** Where the first row of keys ends, side and all, when it is not scrolled. */
function firstRow(room: ParentNode): number | null {
  const grid = room.querySelector('.keys-grid');
  const key = room.querySelector<HTMLElement>('.stkey');
  if (!grid || !key) return null;
  const pad = Number.parseFloat(getComputedStyle(grid).paddingTop) || 0;
  return grid.getBoundingClientRect().top + pad + key.offsetHeight + 24;
}

export function mouth(room: ParentNode, layout: Layout, live: boolean): Mouth | null {
  const strip = box(room.querySelector('.shell-strip'));
  if (layout === 'upright') {
    const tray = box(room.querySelector('.shell-tray'));
    if (!strip || !tray) return null;
    const foot = strip.top + 2;
    const top = tray.top - OVER;
    // One row of stations stays clear, wherever there is room for that and for a letter.
    const under = foot - (firstRow(room) ?? tray.top);
    return {
      left: strip.left + 5,
      top,
      width: strip.width - 10,
      height: foot - top,
      most: Math.min(foot - tray.top, Math.max(live ? LEAST.live : LEAST.quiet, under)) + BEHIND,
    };
  }
  const column = box(room.querySelector('.shell-side'));
  if (!column) return null;
  const from = layout === 'side' && strip ? strip.top : column.top;
  const clear = layout === 'side' && strip && live ? strip.bottom + 6 : from;
  const top = from - OVER;
  return {
    left: column.left,
    top,
    width: column.width,
    height: column.bottom - top,
    most: column.bottom - Math.max(clear, HEAD_ROOM) - (layout === 'wide' ? OVER : 0) + BEHIND,
  };
}
