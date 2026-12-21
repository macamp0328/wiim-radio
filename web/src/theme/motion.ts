import { useEffect, useState, useSyncExternalStore } from 'react';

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
