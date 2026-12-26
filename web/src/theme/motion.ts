import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * Motion, in script. (In CSS, motion.css does the whole job, so a feature writes nothing.)
 *
 * "Reduce motion" is one switch: the browser's `prefers-reduced-motion`. Anything a feature
 * drives from script (a timer-driven sweep, a count-up, a canvas) asks `useReducedMotion()` and
 * jumps to its end state when it is true.
 */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function mediaQuery(query: string): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : null;
}

/** Follows a CSS media query. False where the browser cannot say (and in tests with no stub). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = mediaQuery(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => mediaQuery(query)?.matches ?? false,
    () => false,
  );
}

/** True when the person asked their device for less motion. */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}

/**
 * Keeps a thing on the page for `ms` after it has gone, so that it can leave with a motion: `shown` is
 * what to draw (what it last was, while `leaving`). One that comes back meanwhile is simply there.
 * What leaves is over already: make it `inert` if it can be pressed.
 */
export function usePresence<T>(now: T | null, ms: number): { shown: T | null; leaving: boolean } {
  const last = useRef(now);
  if (now !== null) last.current = now;
  const here = now !== null;
  const [gone, setGone] = useState(!here);
  if (here && gone) setGone(false);
  useEffect(() => {
    if (here) return;
    const timer = setTimeout(() => setGone(true), ms);
    return () => clearTimeout(timer);
  }, [here, ms]);
  return { shown: here || !gone ? last.current : null, leaving: !here && !gone };
}

/**
 * Keeps `<html data-motion="reduce|full">` in step with the setting, so the CSS rule in
 * motion.css and the script agree. The shell calls this once; a feature never does.
 */
export function useMotionAttribute(): void {
  const reduced = useReducedMotion();
  const [root] = useState(() =>
    typeof document === 'undefined' ? null : document.documentElement,
  );
  useEffect(() => {
    if (!root) return;
    root.dataset.motion = reduced ? 'reduce' : 'full';
  }, [reduced, root]);
}
