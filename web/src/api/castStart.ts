// Whether this page can cast to a TV at all (#334), and the way there when it can.
import { cast as APP } from '../../site.json';
import type { CastOptions } from './casting';
import { createGoogleSender } from './castSender';
import { hostedBuild } from './site';

/** The same signs Google's script goes by: Chrome and its kin have them, and no iPhone does. */
export function canCast(win: Window = window): boolean {
  return 'chrome' in win && Boolean((win.navigator as { presentation?: unknown }).presentation);
}

/** For `createStore`. Making it asks nothing of Google: that waits for a tap, or for a cast to find again. */
export function castOptions(hosted = hostedBuild(), win: Window = window): CastOptions | undefined {
  return hosted && canCast(win) ? { sender: createGoogleSender(APP) } : undefined;
}
