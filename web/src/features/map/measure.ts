// How wide the map is drawn, so that its layout knows how much of it a face covers.
import { useLayoutEffect, useState } from 'react';

/** Widths are taken in steps this big, so that a scrollbar or a rounding does not move a face. */
const STEP = 8;

/**
 * The width a drawing is laid out for: its own, stepped down to where things take more room. Nothing
 * measured yet (or a test, which has no layout) counts as a phone's.
 */
export function wideFor(width: number): number {
  const stepped = Math.floor((width + 0.5) / STEP) * STEP;
  return stepped > 0 ? stepped : 344;
}

/**
 * The size of the element that takes the returned ref, measured before the first paint and again
 * whenever it changes: null until then, so that nothing is laid out for a width it does not have. The
 * element may come later than the piece itself (while it loads). A test, which has no layout, reads as
 * a size of nothing.
 */
export function useBox(): [
  (element: HTMLElement | null) => void,
  { width: number; height: number } | null,
] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () =>
      setBox((old) => {
        const next = { width: element.clientWidth, height: element.clientHeight };
        return old && old.width === next.width && old.height === next.height ? old : next;
      });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [element]);
  return [setElement, box];
}
