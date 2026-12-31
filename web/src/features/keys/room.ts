// Room at the foot of the tray for a paper that lies over it ("Not reaching you"), so that the last
// stations can be scrolled clear of it and a key that Tab comes to stops above it. The dial needs none
// (every station comes to its needle, above the paper), nor does the one row of a phone on its side:
// both have a padding of their own in keys.css and take nothing from here.

const ROOM = '--paper-room';
const OVER = '--paper-over';

/** For each tray: stops waiting for the moment when its room can go. */
const waits = new WeakMap<HTMLElement, () => void>();

const roomOf = (grid: HTMLElement) => Number.parseFloat(grid.style.getPropertyValue(ROOM)) || 0;

/**
 * Takes the room away as soon as that moves nothing. A tray scrolled into it would be pulled back by
 * the browser, and the key just tapped would jump from under the finger (#189): then it stays until
 * the listener has scrolled out of it.
 */
function giveBack(grid: HTMLElement): void {
  const look = () => {
    const room = roomOf(grid);
    // Where the tray has a padding of its own, the room is not in it, and nothing can move.
    const inUse = Number.parseFloat(getComputedStyle(grid).paddingBottom) >= room;
    if (inUse && grid.scrollHeight - grid.clientHeight - grid.scrollTop < room) return;
    waits.get(grid)?.();
    grid.style.removeProperty(ROOM);
  };
  waits.set(grid, () => {
    grid.removeEventListener('scroll', look);
    waits.delete(grid);
  });
  grid.addEventListener('scroll', look, { passive: true });
  look();
}

/** Makes the room, and follows the paper and the tray while both are there. Returns: the paper goes. */
export function makeRoom(grid: HTMLElement, paper: HTMLElement): () => void {
  waits.get(grid)?.();
  const measure = () => {
    // Where the paper comes to lie, not where it is on its way up.
    const top = (paper.offsetParent?.getBoundingClientRect().top ?? 0) + paper.offsetTop;
    const covered = Math.ceil(grid.getBoundingClientRect().bottom - top);
    if (covered <= 0) return;
    grid.style.setProperty(OVER, `${covered}px`);
    // Never less than it was: that could move the keys.
    if (covered > roomOf(grid)) grid.style.setProperty(ROOM, `${covered}px`);
  };
  measure();
  const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
  sizes?.observe(grid);
  sizes?.observe(paper);
  return () => {
    sizes?.disconnect();
    grid.style.removeProperty(OVER);
    giveBack(grid);
  };
}
