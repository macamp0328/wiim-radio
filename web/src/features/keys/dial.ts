// The dial (#346): what the tray does by itself when its keys are big and one to a row. How it looks
// and how a key grows on its way to the middle is keys.css; the browser plays that by the scroll.

/** The click of the dial under a finger, in ms. */
const TICK_MS = 6;

const cellsOf = (grid: HTMLElement) => [...grid.children] as HTMLElement[];

/** The dial lies on its side on a phone on its side. */
const sideways = (grid: HTMLElement) => grid.scrollWidth > grid.clientWidth + 1;

/** How far to scroll for this cell to stand where the first one does with no scroll at all. */
const placeOf = (cell: HTMLElement, first: HTMLElement, across: boolean) =>
  across ? cell.offsetLeft - first.offsetLeft : cell.offsetTop - first.offsetTop;

/** Which cell stands at the middle of the dial, or is the first one in sight in the small tray. */
export function cellAt(grid: HTMLElement): number {
  const cells = cellsOf(grid);
  const [first] = cells;
  if (!first) return 0;
  const across = sideways(grid);
  const at = across ? grid.scrollLeft : grid.scrollTop;
  let best = 0;
  let least = Number.POSITIVE_INFINITY;
  cells.forEach((cell, i) => {
    const far = Math.abs(placeOf(cell, first, across) - at);
    if (far < least) {
      least = far;
      best = i;
    }
  });
  return best;
}

/** Turn to a station at once, with no run-up: the page has just drawn the keys. */
export function turnTo(grid: HTMLElement, index: number): void {
  const cells = cellsOf(grid);
  const [first] = cells;
  const cell = cells[index];
  if (!first || !cell) return;
  if (sideways(grid)) grid.scrollLeft = placeOf(cell, first, true);
  else grid.scrollTop = placeOf(cell, first, false);
}

/** A small click in the hand for each station that goes by, while a finger turns the dial. */
export function watchDial(grid: HTMLElement): () => void {
  let at = cellAt(grid);
  let turned = false;
  const over = new AbortController();
  const options = { passive: true, signal: over.signal };
  grid.addEventListener('touchmove', () => (turned = true), options);
  // A mouse, a key press, or the page itself turns it without a click.
  grid.addEventListener('wheel', () => (turned = false), options);
  grid.addEventListener('scrollend', () => (turned = false), options);
  grid.addEventListener(
    'scroll',
    () => {
      const now = cellAt(grid);
      if (now === at) return;
      at = now;
      if (turned) navigator.vibrate?.(TICK_MS);
    },
    options,
  );
  return () => over.abort();
}
