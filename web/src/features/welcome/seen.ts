// Who is greeted, and that it has been: one line on the device, `welcome-closed`, with the day (#571). Never
// a cookie, and nothing leaves the device. `/privacy` says so (web/hosted/privacy.html).
import { useSyncExternalStore } from 'react';
import { LAST_KEY } from '../../api/comeback';
import { PLAYED_KEY } from '../figures/memory';

/** The day the letter was put away, or a station was pressed with it there. */
export const SEEN_KEY = 'welcome-closed';
/** Written and taken away again at once, to find out whether this browser keeps anything. */
const PROBE_KEY = 'welcome-probe';

/**
 * Nobody has been here on this device: no letter put away, and no station ever played. Not where nothing
 * can be kept: that would greet the same person every time. Asked once, as the page starts.
 */
export function neverMet(): boolean {
  try {
    const kept = globalThis.localStorage;
    if (!kept) return false;
    if ([SEEN_KEY, LAST_KEY, PLAYED_KEY].some((key) => kept.getItem(key) !== null)) return false;
    kept.setItem(PROBE_KEY, '1');
    kept.removeItem(PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Not on the first paint: a page that is shut again after two seconds greets once more. */
export function noteSeen(now = new Date()): void {
  try {
    globalThis.localStorage?.setItem(SEEN_KEY, now.toLocaleDateString('en-CA'));
  } catch {
    // it took a line when the page started, so this is rare; then it may come once more
  }
}

// ---- "What is this?", in More ----

const listeners = new Set<() => void>();
let asks = 0;

/** Bring the letter back, whatever the device remembers. */
export function askAgain(): void {
  asks++;
  for (const tell of listeners) tell();
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

/** How often it has been asked for since the page opened. */
export const useAsked = (): number =>
  useSyncExternalStore(
    subscribe,
    () => asks,
    () => 0,
  );
