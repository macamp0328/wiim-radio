// A page left open keeps the code it was opened with, and phones keep a tab for days (#304). So when
// someone comes back to it, it asks whether a newer build is live, and loads it if this is a good
// moment. Never while there is sound, or the lock screen may still hold a paused station, or anything
// is under way. It says nothing either way, and any failure means: leave the page as it is.
//
// "Newer" is read from the page itself: the names of the script and style files `index.html` asks
// for, which the build names after what is in them. So a deploy that leaves the page as it was
// (`build.json`'s commit moves all the same) reloads nobody, the Mac and the public site need
// nothing of their own, and the content policy already allows it (`connect-src 'self'`).
import { useEffect, useRef } from 'react';
import { useOnAir } from '../api';
import { changing } from '../api/changing';
import { markReload } from '../api/reload';
import type { PhoneState } from '../api/types';

/** Ask at most this often. */
export const ASK_EVERY_MS = 3 * 60_000;
/** How long a paused or given-up station is left on the lock screen before a reload may take it. */
export const HELD_MS = 60 * 60_000;
/** The first moments after a touch. */
export const TOUCH_MS = 5000;
/** An answer slower than this is too late to act on: the person is using the page by then. */
export const ANSWER_MS = 5000;
/** Where the builds already loaded for are written, so that none is loaded for twice. */
export const TRIED_KEY = 'fresh-page';

const TOUCHES = [
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchmove',
  'keydown',
  'wheel',
  'input',
];

/** The build a document is of: its own script and style files. Null when it names no script. */
export function buildOf(page: Document): string | null {
  const named = (selector: string, attribute: string) =>
    [...page.querySelectorAll(selector)]
      .map((el) => /(?:^|\/)assets\/([^/?#]+)/.exec(el.getAttribute(attribute) ?? '')?.[1])
      .filter((name) => name !== undefined);
  const scripts = named('script[type="module"][src]', 'src');
  if (!scripts.length) return null; // `npm run dev`, or a page that is not this one
  return [...scripts, ...named('link[rel="stylesheet"][href]', 'href')].sort().join(' ');
}

// Read as the page starts, before any part fetched later can add files of its own.
const startedAs = typeof document === 'undefined' ? null : buildOf(document);

/** The build that is live, or null for any answer that does not plainly say. */
async function liveBuild(): Promise<string | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ANSWER_MS);
  try {
    const answer = await fetch(window.location.pathname, {
      cache: 'no-store',
      signal: stop.signal,
    });
    if (!answer.ok || !answer.headers.get('content-type')?.includes('text/html')) return null;
    return buildOf(new DOMParser().parseFromString(await answer.text(), 'text/html'));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Write down that this build is being loaded for. False when it already was, or when it cannot be
 * written down (storage refused): without the note, a page that came back old would loop.
 */
function firstTry(build: string): boolean {
  try {
    const tried: unknown = JSON.parse(window.sessionStorage.getItem(TRIED_KEY) ?? '[]');
    if (!Array.isArray(tried) || tried.includes(build)) return false;
    const note = JSON.stringify([...tried.slice(-9), build]);
    window.sessionStorage.setItem(TRIED_KEY, note);
    return window.sessionStorage.getItem(TRIED_KEY) === note;
  } catch {
    return false;
  }
}

/** A box asking something, a key at work, or words typed that a reload would lose. */
function inTheMiddle(): boolean {
  if (changing()) return true;
  const open = '[role="dialog"], [role="alertdialog"], dialog[open], [aria-busy="true"]';
  if (document.querySelector(open)) return true;
  // The password field takes the focus by itself, so only what has been typed counts.
  return [...document.querySelectorAll<HTMLInputElement>('input, textarea')].some(
    (field) => !field.readOnly && field.value !== '',
  );
}

export interface FreshPageOptions {
  /** The build this page is. Default: the one it started as. */
  own?: string | null;
  reload?: () => void;
}

export function useFreshPage(options: FreshPageOptions = {}): void {
  const { phone, switching, stopping, cast } = useOnAir();
  const own = options.own === undefined ? startedAs : options.own;
  const reload = useRef(options.reload);
  reload.current = options.reload;

  const now = useRef<{ phone: PhoneState; busy: boolean }>({ phone, busy: false });
  // A cast in any state but off (#334): a reload would drop the remote.
  now.current = { phone, busy: Boolean(switching) || stopping || cast.phase !== 'off' };

  /** Since when this phone has held a station without sound. */
  const heldSince = useRef<number | null>(null);
  const held = phone.status === 'paused' || phone.status === 'error';
  useEffect(() => {
    heldSince.current = held ? Date.now() : null;
  }, [held]);

  useEffect(() => {
    if (!own) return;
    let askedAt = -Infinity;
    let asking = false;
    let returnedAt = 0;
    let touchedAt = -Infinity;

    const goodMoment = (): boolean => {
      const { status, ready } = now.current.phone;
      if (status === 'playing' || status === 'loading') return false;
      // A station waiting for its first tap (#297) has sounded nowhere: nothing to keep.
      if (status !== 'stopped' && !ready) {
        if (heldSince.current === null || Date.now() - heldSince.current < HELD_MS) return false;
      }
      if (document.hidden || navigator.onLine === false || now.current.busy) return false;
      if (touchedAt >= returnedAt || Date.now() - touchedAt < TOUCH_MS) return false;
      return !inTheMiddle();
    };

    const comeBack = async () => {
      if (document.hidden || asking) return;
      returnedAt = Date.now();
      if (returnedAt - askedAt < ASK_EVERY_MS || !goodMoment()) return;
      asking = true;
      askedAt = returnedAt;
      const live = await liveBuild();
      asking = false;
      // Looked at again: the answer took a moment, and the moment may have gone.
      if (!live || live === own || !goodMoment() || !firstTry(live)) return;
      // The page that loads next must start no sound (#297).
      markReload();
      // The address stays, so the person is on the same screen afterwards.
      if (reload.current) reload.current();
      else window.location.reload();
    };

    const touched = () => {
      touchedAt = Date.now();
    };
    const shown = () => void comeBack();
    // From the back and forward cache the page wakes with its old code.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void comeBack();
    };
    const how = { capture: true, passive: true };
    for (const name of TOUCHES) window.addEventListener(name, touched, how);
    document.addEventListener('visibilitychange', shown);
    window.addEventListener('pageshow', restored);
    return () => {
      for (const name of TOUCHES) window.removeEventListener(name, touched, how);
      document.removeEventListener('visibilitychange', shown);
      window.removeEventListener('pageshow', restored);
    };
  }, [own]);
}
