// The tray the browser scrolls itself: the small keys, and the plain list under "reduce motion". The
// dial has its own rule (dial.ts).

/** A tray the browser is scrolling says so about every frame. This long after it last did, it may
    still have been on its way when the finger came down, in ms. */
export const MOVING_MS = 100;

const scrolledAt = new WeakMap<Element, number>();

/** The tray has just scrolled: `at` is the event's own time. */
export const noteScroll = (tray: Element, at: number) => void scrolledAt.set(tray, at);

/**
 * Did this finger come down on a tray that was still scrolling (#506)? Then it is there to stop it,
 * and is neither a hold nor a tap. The fling's last `scroll` can reach the page before the finger
 * does, so the key that watches from the touch on never hears of one. Never a mouse: it stops
 * nothing, and a click as a wheel comes to rest is a click.
 */
export function onAMovingTray(key: Element, down: PointerEvent | Event): boolean {
  if ((down as PointerEvent).pointerType === 'mouse') return false;
  const tray = key.closest('.keys-grid:not([data-dial] *)');
  const last = tray && scrolledAt.get(tray);
  return typeof last === 'number' && down.timeStamp - last < MOVING_MS;
}
