// The screensaver coming on by itself: after 5 minutes with no touch, key, scroll or pointer move,
// and only while something is playing (decided for #82 on 21 Dec 2026), which a stream paused on
// this phone is not. On a phone it never does: there it starts only when it is opened (#196). The shell mounts the watch once, beside the page;
// it draws nothing. It also remembers where the listener was, so that the screensaver knows where to
// go back to.
import { useEffect, useState } from 'react';
import { heldQuiet, isPhone, useOnAir } from '../../api';
import { parseHash } from '../../shell/routes';

export const IDLE_MS = 5 * 60_000;

/** What counts as somebody being there. Listened for on the way down, so no piece can hide it. */
const ACTIVITY = [
  'pointerdown',
  'pointerup',
  'pointermove',
  'touchstart',
  'touchmove',
  'keydown',
  'wheel',
  'scroll',
  'input',
] as const;

/** Addresses it never comes on over: itself and the Last 10 sheet. */
const NEVER_OVER = new Set(['screensaver', 'last10']);

let cameFrom: string | null = null;

/**
 * The address the screensaver was opened from, while it shows: the screen the listener was on when
 * it came on by itself, or the map when opened from its key. Null when the page started on it.
 */
export const returnAddress = () => cameFrom;

/** A box asking something, or a field being filled in, on top of whatever the address says. */
function busy(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) return true;
  return Boolean(
    document.activeElement?.matches(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"]',
    ),
  );
}

export function ScreensaverWatch() {
  const onAir = useOnAir();
  const { playing, place, locked } = onAir;
  const [route, setRoute] = useState(() => parseHash(window.location.hash).name);

  useEffect(() => {
    let last = window.location.hash;
    const onChange = () => {
      const next = window.location.hash;
      const name = parseHash(next).name;
      if (name !== 'screensaver') cameFrom = null;
      else if (parseHash(last).name !== 'screensaver') cameFrom = last || '#/';
      last = next;
      setRoute(name);
    };
    window.addEventListener('hashchange', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      cameFrom = null;
    };
  }, []);

  // Paused, the station is kept and its key stays latched, but there is nothing to be idle beside.
  // One already showing is not touched by this: it is never armed over itself. Nor does it come on
  // while a TV shows it (#334): this device is the remote then.
  const elsewhere = heldQuiet(onAir) || place === 'tv';
  // Behind the lock of a hosted site (#93) the address must not move: unlocking shows what it names.
  const away = elsewhere || locked || NEVER_OVER.has(route);
  const armed = playing !== null && !away && !isPhone();
  useEffect(() => {
    if (!armed) return;
    let last = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const touched = () => {
      last = Date.now();
    };
    // One timer that looks at the last touch when it rings, so a moving mouse sets no timers.
    const ring = () => {
      const left = IDLE_MS - (Date.now() - last);
      if (left > 0) {
        timer = setTimeout(ring, left);
      } else if (document.visibilityState !== 'visible' || busy()) {
        last = Date.now();
        timer = setTimeout(ring, IDLE_MS);
      } else {
        window.location.hash = '#/screensaver';
      }
    };
    timer = setTimeout(ring, IDLE_MS);
    const how = { capture: true, passive: true };
    for (const event of ACTIVITY) window.addEventListener(event, touched, how);
    // Coming back to the page is somebody being there, however long it was away.
    document.addEventListener('visibilitychange', touched);
    return () => {
      clearTimeout(timer);
      for (const event of ACTIVITY) window.removeEventListener(event, touched, how);
      document.removeEventListener('visibilitychange', touched);
    };
  }, [armed]);

  return null;
}
