// The slow things that run while the screensaver shows: the device's clock, the burn-in drift and
// the Screen Wake Lock.
import { useEffect, useState } from 'react';

/** The device's own time, read again as each minute turns (and when the page comes back). */
export function useDeviceClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      setNow(Date.now());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

/** How long the picture stays on the same pixels. */
export const DRIFT_MS = 2 * 60_000;

/** The places it takes in turn, in pixels from home: a loop, never more than 8 px out. */
export const DRIFT: readonly (readonly [x: number, y: number])[] = [
  [0, 0],
  [5, -3],
  [8, 2],
  [4, 7],
  [-2, 8],
  [-7, 4],
  [-8, -2],
  [-4, -6],
];

/** On a TV, which may show it all day: the same way round, three times as far. The safe edge has the room. */
export const TV_DRIFT: typeof DRIFT = DRIFT.map(([x, y]) => [x * 3, y * 3]);

/**
 * The burn-in guard: every two minutes the whole picture (sign, clock, map, words, ticker and key)
 * moves one step round `places`, so nothing bright sits on the same pixels for hours. It is a guard,
 * not decoration, so it stays under "reduce motion" (where it moves without gliding).
 */
export function useDrift(places = DRIFT): readonly [x: number, y: number] {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => (s + 1) % places.length), DRIFT_MS);
    return () => clearInterval(timer);
  }, [places]);
  return places[step] ?? [0, 0];
}

/** With nothing playing for this long, the screen may go dark as it usually would (#469). */
export const REST_MS = 10 * 60_000;

/** True while something plays, and for REST_MS after it stops. */
export function useAwhile(playing: boolean): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (playing) {
      setOver(false);
      return;
    }
    const timer = setTimeout(() => setOver(true), REST_MS);
    return () => clearTimeout(timer);
  }, [playing]);
  return playing || !over;
}

/**
 * Keeps the screen awake for as long as `on`, where the browser can. It asks again when the page
 * comes back (the browser lets go of the lock when the page is hidden) and lets go at the end.
 * A browser with no such thing (or over plain HTTP), or one that says no, is left alone quietly.
 */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    const wakeLock = on ? (navigator as { wakeLock?: WakeLock }).wakeLock : undefined;
    if (!wakeLock) return;
    let held: WakeLockSentinel | null = null;
    let over = false;
    const letGo = (lock: WakeLockSentinel) => void Promise.resolve(lock.release()).catch(() => {});
    const ask = async () => {
      if (over || document.visibilityState !== 'visible' || (held && !held.released)) return;
      try {
        const lock = await wakeLock.request('screen');
        // Closed while asking, or two asks crossed: only one lock is kept.
        if (over || (held && !held.released)) letGo(lock);
        else held = lock;
      } catch {
        // Refused (a low battery, a policy): the screen sleeps as it would have.
      }
    };
    const onVisible = () => void ask();
    void ask();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (held) letGo(held);
      held = null;
    };
  }, [on]);
}
