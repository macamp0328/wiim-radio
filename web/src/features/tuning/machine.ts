// How long the tuning-in motion lasts, worked out from what the store says. It only watches: it
// never starts, stops or waits on any audio or switch.
//
// The store marks the station being tuned (`tuning`). That mark alone is not enough to draw from:
// after a house switch the store drops it before the fresh answer arrives, so for a moment the old
// station looks like it is playing again, and a phone stream can start too quickly to be seen. So
// a switch is held here until the store shows how it ended.
//
//   idle -> tuning -> locking -> idle     the switch landed
//             |  \-> failing -> idle      it failed or was stopped: the dial goes, and says no more
//             |  \-> idle                 the page changed mode
//             \-> waiting                 still not done after TUNE_MAX_MS: hold the picture still
import { type OnAir, type SoundPlace, sounds } from '../../api';

/** The shortest the tuning lasts before it locks on, so the needle can reach the station. */
export const TUNE_MIN_MS = 1200;
/** The longest the loops run. A switch still underway after this keeps its words, held still. */
export const TUNE_MAX_MS = 15_000;
/** The flourish when the station locks in. */
export const LOCK_MS = 600;
/** The way out when it does not: the needle falls and the dial is gone. */
export const FAIL_MS = 250;
/** How long after a house switch to wait for the answer that says how it ended. */
export const SETTLE_MS = 2500;

export type TunePhase = 'idle' | 'tuning' | 'waiting' | 'locking' | 'failing';

export interface TuneView {
  phase: TunePhase;
  /** The station being tuned to, or null when idle. */
  slot: number | null;
  /** The station left behind (where the needle starts), or null when nothing was on. */
  from: number | null;
  /** True for the house, false for this phone or its TV. */
  house: boolean;
  /** Counts the switches, so that a second one can start its motion again. */
  run: number;
}

export interface TuneMachine {
  /** Tell it the store's latest answer. Seeing the same answer again does nothing. */
  see(onAir: OnAir): void;
  get(): TuneView;
  subscribe(listener: () => void): () => void;
}

/** The station that is on. One waiting for its first tap (#297) is not: that tap tunes it in. */
const onSlot = (onAir: OnAir | null): number | null =>
  onAir?.playing && sounds(onAir.playing) ? onAir.playing.slot : null;

export function createTuneMachine(): TuneMachine {
  let view: TuneView = { phase: 'idle', slot: null, from: null, house: true, run: 0 };
  const listeners = new Set<() => void>();
  let seen: OnAir | null = null;
  let place: SoundPlace | null = null;
  /** The station that was on, last time nothing was being tuned. */
  let settled: number | null = null;
  let startedAt = 0;
  /** The streamers of the last answer that still showed the switch: a new list is a new answer. */
  let devices: OnAir['devices'] = [];
  let lockTimer: ReturnType<typeof setTimeout> | undefined;
  let maxTimer: ReturnType<typeof setTimeout> | undefined;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;

  function show(patch: Partial<TuneView>): void {
    view = { ...view, ...patch };
    for (const l of [...listeners]) l();
  }

  function clearTimers(): void {
    for (const t of [lockTimer, maxTimer, settleTimer, endTimer]) clearTimeout(t);
    lockTimer = maxTimer = settleTimer = endTimer = undefined;
  }

  function end(): void {
    if (view.phase === 'idle') return;
    clearTimers();
    settled = onSlot(seen);
    show({ phase: 'idle', slot: null, from: null });
  }

  /** It did not land. Only the picture still has a moment to go: every word is right at once. */
  function fail(): void {
    if (view.phase !== 'tuning' && view.phase !== 'waiting') return;
    clearTimers();
    settled = onSlot(seen);
    endTimer = setTimeout(end, FAIL_MS);
    show({ phase: 'failing' });
  }

  function start(slot: number, from: number | null, house: boolean, onAir: OnAir): void {
    clearTimers();
    startedAt = Date.now();
    devices = onAir.devices;
    maxTimer = setTimeout(() => {
      if (view.phase === 'tuning') show({ phase: 'waiting' });
    }, TUNE_MAX_MS);
    show({ phase: 'tuning', slot, from, house, run: view.run + 1 });
  }

  function lock(): void {
    clearTimers();
    settled = view.slot;
    endTimer = setTimeout(end, LOCK_MS);
    show({ phase: 'locking' });
  }

  /** The store no longer marks the station as being tuned: find out how it ended. */
  function judge(onAir: OnAir): void {
    if (onAir.stopping) {
      fail();
      return;
    }
    if (onSlot(onAir) === view.slot) {
      clearTimeout(settleTimer);
      settleTimer = undefined;
      const left = TUNE_MIN_MS - (Date.now() - startedAt);
      if (left <= 0) lock();
      else if (lockTimer === undefined) lockTimer = setTimeout(lock, left);
      return;
    }
    clearTimeout(lockTimer);
    lockTimer = undefined;
    // This phone knows at once, and so does a TV that says it plays or not. The house says so with its next answer: the one in hand may
    // still be from before the switch.
    const loading = onAir.starting && onAir.leader?.slot === view.slot;
    if (onAir.place !== 'house' || (onAir.devices !== devices && !loading)) {
      fail();
      return;
    }
    if (loading) {
      clearTimeout(settleTimer);
      settleTimer = undefined;
    } else if (settleTimer === undefined) {
      settleTimer = setTimeout(fail, SETTLE_MS);
    }
  }

  function see(onAir: OnAir): void {
    if (onAir === seen) return;
    seen = onAir;
    if (place !== onAir.place) {
      // House, This phone and a TV are different radios: nothing carries over.
      if (place !== null) {
        end();
        settled = null;
      }
      place = onAir.place;
    }
    const target = onAir.stations.find((s) => s.tuning) ?? null;
    const running = view.phase !== 'idle' && view.phase !== 'failing';
    // A station that is already on and is only buffering again is not being tuned in.
    const on = running ? view.slot : settled;
    if (target && target.slot !== on) {
      start(target.slot, on, onAir.place === 'house', onAir);
      return;
    }
    if (!running) {
      if (!target) settled = onSlot(onAir);
      return;
    }
    if (view.phase === 'locking') {
      if (!target && onAir.playing?.slot !== view.slot) end();
      return;
    }
    if (target) {
      // Still underway.
      devices = onAir.devices;
      clearTimeout(settleTimer);
      clearTimeout(lockTimer);
      settleTimer = lockTimer = undefined;
      return;
    }
    judge(onAir);
  }

  return {
    see,
    get: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
