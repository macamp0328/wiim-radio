// Evening the stations out (#247). Stations run at different levels, so a change of station can
// jump in volume. With the listener's switch on (More, "Even out loud stations"; on to begin with),
// a station louder than the target is turned down to it by one fixed step, on the audio element. Nothing is ever
// turned up, so a quieter station, and one nobody has measured, plays as it is. The figures are the
// server's (`onair/stations.py`, `docs/station-loudness.md`). The store sets the volume; this file
// says what it is and keeps the switch. No React here: the store reads it.

/** The level a louder station is brought down to, in LUFS. */
export const TARGET_LUFS = -18;

/** Whether the stations are evened out on a device where nobody has touched the switch. */
export const EVENED_BY_DEFAULT = true;

/** Where the device keeps the choice. */
export const EVENED_KEY = 'even-out';

const listeners = new Set<() => void>();
let chosen: boolean | null = null;

function remembered(): boolean {
  try {
    const kept = globalThis.localStorage?.getItem(EVENED_KEY);
    return kept === 'on' || kept === 'off' ? kept === 'on' : EVENED_BY_DEFAULT;
  } catch {
    return EVENED_BY_DEFAULT; // some browsers refuse storage
  }
}

export function isEvened(): boolean {
  chosen ??= remembered();
  return chosen;
}

export function setEvened(next: boolean): void {
  if (next === isEvened()) return;
  chosen = next;
  try {
    globalThis.localStorage?.setItem(EVENED_KEY, next ? 'on' : 'off');
  } catch {
    // it holds until the page closes
  }
  for (const tell of listeners) tell();
}

/** Hear of the switch being turned. Returns the way to stop. */
export function onEvenedChange(tell: () => void): () => void {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

/** As if the page had just opened (tests). */
export function forgetEvened(): void {
  chosen = null;
  asked = false;
  works = false;
}

/** The volume, 0 to 1, that a station's stream is played at, given its `loudness` in LUFS. */
export function volumeFor(loudness: number | undefined): number {
  if (!isEvened() || loudness === undefined) return 1;
  // The element's volume multiplies the sound, so a step of N dB is 10 to the power of N/20.
  return Math.min(1, 10 ** ((TARGET_LUFS - loudness) / 20));
}

// ---- whether this browser lets a page set the volume ---------------------------------------------

/**
 * How long after setting a volume it is read back. An iPhone ignores what a page sets, but says so
 * late: it reads back as set at once, and full again a few milliseconds later (iOS 27.3).
 */
export const VOLUME_READ_MS = 500;

const waiting = new Set<() => void>();
let asked = false;
let works = false;

/**
 * Ask, once a page: set a volume on an audio element and read it back a moment later. Never guessed
 * from the browser's name. Ask early, so that the answer is in before anything draws by it.
 */
export function askVolume(): void {
  if (asked) return;
  asked = true;
  try {
    const probe = new Audio();
    probe.volume = 0.5;
    setTimeout(() => {
      works = probe.volume === 0.5;
      for (const tell of waiting) tell();
    }, VOLUME_READ_MS);
  } catch {
    // no audio at all: nothing to even out
  }
}

/** True once the browser has kept a volume it was given; false before, and where it does not. */
export function volumeWorks(): boolean {
  return works;
}

export function onVolumeAnswer(tell: () => void): () => void {
  waiting.add(tell);
  return () => void waiting.delete(tell);
}
