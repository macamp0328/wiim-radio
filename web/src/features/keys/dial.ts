// The dial (#346): what the tray does by itself when its keys are big and one to a row. How it looks
// and how a key grows on its way to the middle is keys.css; the browser plays that by the scroll.

/** The click of the dial under a finger, in ms. */
const TICK_MS = 6;

/** A wheel's one notch is at least this far, in px. A trackpad sends many smaller moves. */
const NOTCH = 50;
/** How far those smaller moves add up to for one station, in px. */
const TURN = 120;
/** After this long without the wheel, the next move starts afresh, in ms. */
const REST_MS = 250;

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

/** Turn to a station so that the eye can follow. */
function rollTo(grid: HTMLElement, index: number): void {
  const cells = cellsOf(grid);
  const [first] = cells;
  const cell = cells[index];
  if (!first || !cell) return;
  const across = sideways(grid);
  const place = placeOf(cell, first, across);
  if (Math.abs(place - (across ? grid.scrollLeft : grid.scrollTop)) < 1) return;
  // The browser would aim at the key as it leans now, and stop beside the middle. So it turns
  // without snapping, and snaps again once it is there.
  if ('onscrollend' in window) grid.style.scrollSnapType = 'none';
  grid.scrollTo({ [across ? 'left' : 'top']: place, behavior: 'smooth' });
}

/**
 * A wheel that rolls up and down turns the dial that lies on its side, a station a notch. It cannot
 * just add to the scroll, as the small tray does: the dial snaps, and would click straight back.
 */
function wheelTurns(grid: HTMLElement): (event: WheelEvent) => void {
  let to = 0;
  let rolled = 0;
  let last = Number.NEGATIVE_INFINITY;
  return (event) => {
    const { deltaX, deltaY, timeStamp } = event;
    // Upright, or rolled sideways: the browser turns it. With Ctrl it zooms the page.
    if (event.ctrlKey || !sideways(grid) || Math.abs(deltaY) <= Math.abs(deltaX)) return;
    if (timeStamp - last > REST_MS) {
      to = cellAt(grid);
      rolled = 0;
    }
    last = timeStamp;
    // Firefox may count in lines, not px: three to a notch.
    const far = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? deltaY : deltaY * 40;
    if (Math.sign(far) !== Math.sign(rolled)) rolled = 0;
    rolled += far;
    if (Math.abs(far) < NOTCH && Math.abs(rolled) < TURN) return;
    rolled = 0;
    to = Math.min(grid.children.length - 1, Math.max(0, to + Math.sign(far)));
    rollTo(grid, to);
  };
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
  grid.addEventListener('wheel', wheelTurns(grid), options);
  // Tab brings the next station to the needle. A tap also gives a key the focus, and moves nothing.
  grid.addEventListener(
    'focusin',
    ({ target }) => {
      if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
      const at = cellsOf(grid).findIndex((cell) => cell.contains(target));
      // Once the browser has done its own scroll to the key.
      if (at >= 0) requestAnimationFrame(() => rollTo(grid, at));
    },
    options,
  );
  grid.addEventListener(
    'scrollend',
    () => {
      turned = false;
      grid.style.scrollSnapType = '';
    },
    options,
  );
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
