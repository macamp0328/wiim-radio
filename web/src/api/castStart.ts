// Whether this page can cast to a TV at all (#334), and the way there when it can.
//
// Until the TV's page is published with Google, only the TVs named in its console can open it, so the
// control is there for whoever asks: `?cast=test` on the address, once, and this browser remembers.
// `?cast=off` forgets.
import { cast as APP } from '../../site.json';
import type { CastOptions } from './casting';
import { createGoogleSender } from './castSender';
import { hostedBuild } from './site';

export const CAST_TEST_KEY = 'cast-test';

/** The same signs Google's script goes by: Chrome and its kin have them, and no iPhone does. */
export function canCast(win: Window = window): boolean {
  return 'chrome' in win && Boolean((win.navigator as { presentation?: unknown }).presentation);
}

/** Take `?cast=` off the address, so that a shared link does not carry it, and say what is remembered. */
export function castAsked(win: Window = window): boolean {
  const url = new URL(win.location.href);
  const said = url.searchParams.get('cast');
  if (said !== null) {
    url.searchParams.delete('cast');
    win.history.replaceState(win.history.state, '', url);
  }
  if (said === 'test' || said === 'off') {
    try {
      if (said === 'test') win.localStorage.setItem(CAST_TEST_KEY, 'on');
      else win.localStorage.removeItem(CAST_TEST_KEY);
    } catch {
      // storage that will not answer: for this page only
    }
    return said === 'test';
  }
  try {
    return win.localStorage.getItem(CAST_TEST_KEY) === 'on';
  } catch {
    return false;
  }
}

/** For `createStore`. Making it asks nothing of Google: that waits for a tap, or for a cast to find again. */
export function castOptions(hosted = hostedBuild(), win: Window = window): CastOptions | undefined {
  return hosted && castAsked(win) && canCast(win) ? { sender: createGoogleSender(APP) } : undefined;
}
