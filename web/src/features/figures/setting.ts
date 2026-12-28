// The listener's own switch for the figures (More, "Little figures"), kept on the device. On to begin with.
import { useSyncExternalStore } from 'react';
import { welcome } from './memory';

/** Where the device keeps it. */
export const FIGURES_KEY = 'figures';

const listeners = new Set<() => void>();
let on: boolean | null = null;

export function figuresOn(): boolean {
  if (on === null) {
    try {
      on = globalThis.localStorage?.getItem(FIGURES_KEY) !== 'off';
    } catch {
      on = true; // some browsers refuse storage
    }
  }
  return on;
}

export function setFigures(next: boolean): void {
  if (next === figuresOn()) return;
  on = next;
  if (next) welcome();
  try {
    globalThis.localStorage?.setItem(FIGURES_KEY, next ? 'on' : 'off');
  } catch {
    // it holds until the page closes
  }
  for (const tell of listeners) tell();
}

/** As if the page had just opened (tests). */
export function forgetFigures(): void {
  on = null;
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export function useFigures(): boolean {
  return useSyncExternalStore(subscribe, figuresOn, () => true);
}
