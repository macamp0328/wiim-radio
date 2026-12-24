// Whether this is a phone: what the words on screen call the thing in the hand (#212), and where the
// screensaver starts only when it is opened (#196). Told by what it is like to hold, never by its
// user agent.

import type { SoundPlace } from './types';

/** A screen whose shorter side is under this, in CSS px, is a phone's. */
export const PHONE_SIDE = 600;

/** A finger is the pointer, and nothing hovers. */
const TOUCH = '(pointer: coarse) and (hover: none)';

/**
 * A phone: a finger is its pointer (coarse, and nothing hovers) and its screen is small. A tablet
 * has the finger but not the size, and a small laptop window has neither.
 */
export function isPhone(win: Window = window): boolean {
  const touch = win.matchMedia?.(TOUCH).matches ?? false;
  return touch && Math.min(win.screen.width, win.screen.height) < PHONE_SIDE;
}

export type DeviceWord = 'phone' | 'device';

/** Where the sound comes out, for "your ...". */
export type SoundWord = 'house' | 'TV' | DeviceWord;

export const soundWord = (place: SoundPlace): SoundWord =>
  place === 'house' ? 'house' : place === 'tv' ? 'TV' : deviceWord();

/**
 * The word for what the page is on: "this phone" on a phone, "this device" on a computer (a mouse or
 * the like) or a tablet (a finger and a big screen). A browser that says neither keeps the phone's
 * words.
 */
export function deviceWord(win: Window = window): DeviceWord {
  if (isPhone(win)) return 'phone';
  const is = (query: string) => win.matchMedia?.(query).matches ?? false;
  return is('(pointer: fine)') || is(TOUCH) ? 'device' : 'phone';
}
