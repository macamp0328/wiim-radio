// How far this device has read, so that More can put a dot on "What changed". Nothing leaves the device, and the privacy
// page says that it is kept (web/hosted/privacy.html).
import { CHANGES } from './entries';

/** The day of the newest entry there was when the screen was last opened. */
export const SEEN_KEY = 'changes-seen';

const newest = CHANGES[0]?.date ?? '';

/** Is there an entry from after that day? Never where nothing can be kept: the dot would stay for good. */
export function unseen(day = newest): boolean {
  try {
    return day > (window.localStorage.getItem(SEEN_KEY) ?? '');
  } catch {
    return false;
  }
}

export function noteSeen(day = newest): void {
  try {
    if (unseen(day)) window.localStorage.setItem(SEEN_KEY, day);
  } catch {
    // some browsers refuse storage: the dot is there again another time
  }
}
