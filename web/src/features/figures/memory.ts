// What the figures go by, kept on the device: which stations it has heard play, the day one last asked,
// and when the next one is due, so that opening the page again does not bring one sooner. Nothing leaves
// the device.

export const PLAYED_KEY = 'figures-played';
export const ASKED_KEY = 'figures-asked';
export const DUE_KEY = 'figures-due';

const read = (key: string): string | null => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // some browsers refuse storage: it asks again another time
  }
};

export function played(): Set<string> {
  try {
    const kept: unknown = JSON.parse(read(PLAYED_KEY) ?? '[]');
    return new Set(Array.isArray(kept) ? kept.filter((n) => typeof n === 'string') : []);
  } catch {
    return new Set();
  }
}

export function notePlayed(name: string): void {
  const all = played();
  if (all.has(name)) return;
  all.add(name);
  write(PLAYED_KEY, JSON.stringify([...all]));
}

export const askedToday = (now = new Date()): boolean => read(ASKED_KEY) === now.toDateString();
export const noteAsked = (now = new Date()): void => write(ASKED_KEY, now.toDateString());

/** When the next one is due, in ms; 0 for "right away", and null when none has ever come. */
export function due(): number | null {
  const kept = read(DUE_KEY);
  const at = Number(kept);
  return kept === null || !Number.isFinite(at) ? null : at;
}
export const noteDue = (at: number): void => write(DUE_KEY, String(Math.round(at)));
/** Switched on in More: the next time the deck is there, one comes to say hello. */
export const welcome = (): void => noteDue(0);
