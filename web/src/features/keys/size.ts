// Two sizes of station key (#346): `small`, three across, and `big`, one across on a dial. The choice
// is this device's own, so it is kept here and not with the radio's data. The row in More, the tray
// and the page (tokens.css: the rest of it is a little larger too) read it from this one place.
import { useLayoutEffect, useSyncExternalStore } from 'react';

export type KeySize = 'small' | 'big';

/** Where the device keeps it. */
export const SIZE_KEY = 'key-size';

const listeners = new Set<() => void>();
let size: KeySize | null = null;

function remembered(): KeySize {
  try {
    return globalThis.localStorage?.getItem(SIZE_KEY) === 'big' ? 'big' : 'small';
  } catch {
    return 'small'; // some browsers refuse storage
  }
}

export function keySize(): KeySize {
  size ??= remembered();
  return size;
}

export function setKeySize(next: KeySize): void {
  if (next === keySize()) return;
  size = next;
  try {
    globalThis.localStorage?.setItem(SIZE_KEY, next);
  } catch {
    // it holds until the page closes
  }
  for (const tell of listeners) tell();
}

/** As if the page had just opened (tests). */
export function forgetKeySize(): void {
  size = null;
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export function useKeySize(): KeySize {
  return useSyncExternalStore(subscribe, keySize, () => 'small');
}

/** Keeps `<html data-size="big">` in step with it, for the CSS. The shell calls this once. */
export function useSizeAttribute(): void {
  const chosen = useKeySize();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.size = chosen;
    return () => void delete root.dataset.size;
  }, [chosen]);
}
