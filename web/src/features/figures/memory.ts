// What the asking figure goes by, kept on the device: which stations it has heard play, and the day
// one last asked. Nothing leaves the device.

export const PLAYED_KEY = 'figures-played';
export const ASKED_KEY = 'figures-asked';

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
