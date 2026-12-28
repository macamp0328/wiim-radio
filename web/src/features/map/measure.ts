// How wide the map is drawn, so that its layout knows how much of it a face covers.
import { useLayoutEffect, useRef, useState } from 'react';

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

/** A width that has not changed for this long is still. */
export const STILL_MS = 200;

/**
 * The width to lay a drawing out for, as it changes. A window dragged wider or narrower changes it at
 * every frame, and laying a map out takes longer than a frame (#472). So while it keeps moving, the
 * width stays what it was: the drawing places everything by shares of its box, so the last picture is
 * scaled, and it is laid out anew once the width is still.
 *
 * The first width, and a change after a still while (a phone that turns, a window made full screen),
 * are taken at once. `width` is null until something is measured.
 */
export function useLayoutWidth(width: number | null): number {
  const wide = wideFor(width ?? 0);
  const [laid, setLaid] = useState<number | null>(null);
  const changed = useRef(Number.NEGATIVE_INFINITY);
  const measured = width !== null;
  useLayoutEffect(() => {
    if (!measured) return;
    const since = performance.now() - changed.current;
    changed.current = performance.now();
    if (since >= STILL_MS) {
      setLaid(wide);
      return;
    }
    const still = setTimeout(() => setLaid(wide), STILL_MS);
    return () => clearTimeout(still);
  }, [wide, measured]);
  return laid ?? wide;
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
