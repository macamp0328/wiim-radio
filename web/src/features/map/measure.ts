// How wide the map is drawn, so that its layout knows how much of it a chip covers, and how much
// room the screen has left to give it.
import { useLayoutEffect, useState } from 'react';
import { MAP_WIDTH } from './geo';

/** Widths are taken in steps this big, so that a scrollbar or a rounding does not move a chip. */
const STEP = 8;

/**
 * Map units in one CSS pixel, for a drawing this wide. Rounded towards the smaller drawing, where
 * things take more room. Nothing measured yet (or a test, which has no layout) counts as 1.
 */
export function unitFor(width: number): number {
  const stepped = Math.floor((width + 0.5) / STEP) * STEP;
  return stepped > 0 ? MAP_WIDTH / stepped : 1;
}

/**
 * The unit of the element that takes the returned ref, measured before the first paint and again
 * whenever its width changes. The element may come later than the piece itself (while it loads).
 */
export function useUnit(): [(element: HTMLElement | null) => void, number] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [unit, setUnit] = useState(1);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => setUnit(unitFor(element.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [element]);
  return [setElement, unit];
}

/** The room is taken in steps too, and never more than this: past it the sea is only empty. */
const MOST_SPARE = 120;

/** How many map units a box this size has beyond a stage `height` units tall. */
export function spareFor(width: number, boxHeight: number, height: number): number {
  if (width <= 0) return 0;
  const units = (boxHeight * MAP_WIDTH) / width;
  return Math.max(0, Math.min(MOST_SPARE, Math.floor((units - height) / STEP) * STEP));
}

/**
 * The size of the element that takes the returned ref, measured before the first paint and again
 * whenever it changes. A test, which has no layout, reads as nothing.
 */
export function useBox(): [
  (element: HTMLElement | null) => void,
  { width: number; height: number },
] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () =>
      setBox((old) => {
        const next = { width: element.clientWidth, height: element.clientHeight };
        return old.width === next.width && old.height === next.height ? old : next;
      });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [element]);
  return [setElement, box];
}
