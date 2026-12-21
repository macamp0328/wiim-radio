import { vi } from 'vitest';

/**
 * A stand-in for `window.matchMedia` in tests (jsdom has none). Tests choose which queries
 * match and can flip one while the page is mounted:
 *
 *   const media = stubMedia({ '(prefers-reduced-motion: reduce)': true });
 *   media.set('(prefers-reduced-motion: reduce)', false);
 */
export function stubMedia(initial: Record<string, boolean> = {}) {
  const state = new Map(Object.entries(initial));
  const lists = new Map<string, Set<() => void>>();
  const matchMedia = vi.fn((query: string) => {
    const listeners = lists.get(query) ?? new Set<() => void>();
    lists.set(query, listeners);
    return {
      media: query,
      get matches() {
        return state.get(query) ?? false;
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    } as unknown as MediaQueryList;
  });
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  return {
    matchMedia,
    set(query: string, matches: boolean) {
      state.set(query, matches);
      for (const fn of lists.get(query) ?? []) fn();
    },
    /** How many listeners are attached to a query now (to prove they are removed). */
    listeners: (query: string) => lists.get(query)?.size ?? 0,
  };
}

export function unstubMedia() {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'matchMedia');
}
