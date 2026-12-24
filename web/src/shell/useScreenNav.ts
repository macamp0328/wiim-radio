// Opening and closing screens with a keyboard, a screen reader and the Back button (#84):
//
//   - a screen takes focus when it opens, and whatever opened it gets focus back when it closes
//     (Last 10 takes its own focus, in theme/Sheet; the screensaver takes its own too)
//   - Escape closes the screen on top, the same as its back key
//   - closing goes one step Back when that is where it leads, so the Back button does not open
//     again what was just closed
import { useEffect, useRef } from 'react';
import { hrefFor, parseHash } from './routes';
import { SCREENS, type StackedScreen, stackedScreen } from './screens';

export type View = 'deck' | 'last10' | StackedScreen;

export function viewOf(hash: string): View {
  const route = parseHash(hash);
  return route.name === 'last10' ? 'last10' : (stackedScreen(route) ?? 'deck');
}

/** What each history entry of the page says: the address one step Back from it, if ours. */
const cameFrom = (): string | null | undefined =>
  (window.history.state as { onairFrom?: string | null } | null)?.onairFrom;

/**
 * The address the page was on before the one it shows now, or null. Kept with the history entry,
 * so a reload still knows it. Read it after the address has changed.
 */
export const openedFrom = (): string | null => cameFrom() ?? null;

/** Writes that down on an entry that does not say yet. */
function mark(from: string | null): void {
  if (cameFrom() === undefined) window.history.replaceState({ onairFrom: from }, '');
}

/** A step Back has been asked for and the browser has not taken it yet. */
let leaving = false;

/**
 * Goes to `href`. With a list up (a wide window keeps the deck and the header in use beside it) the
 * new address takes the list's place, so that no list is left behind for Back to open again.
 */
export function goTo(href: string): void {
  if (leaving || viewOf(window.location.hash) !== 'last10') {
    window.location.hash = href;
    return;
  }
  // Where the list was opened from is where this leads: a step Back, not a second copy of it.
  if (cameFrom() === href) {
    closeTo(href);
    return;
  }
  window.history.replaceState(window.history.state, '', href);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Goes to `target` without leaving what is being closed one Back away. */
export function closeTo(target: string): void {
  // Pressed twice before the browser has moved: one step Back, not two.
  if (leaving) return;
  if (cameFrom() === target) {
    leaving = true;
    window.addEventListener(
      'popstate',
      () => {
        leaving = false;
      },
      { once: true },
    );
    window.history.back();
    return;
  }
  window.history.replaceState(window.history.state, '', target);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** The sheet closes to whatever it was opened over: the deck, or a screen such as the map. */
export function closeSheet(): void {
  const from = cameFrom();
  closeTo(from && viewOf(from) !== 'last10' ? from : hrefFor({ name: 'deck' }));
}

/** Is going from `from` to `to` what a back key does? */
function closes(from: View, to: View): boolean {
  if (to === 'deck') return true;
  if (from === 'deck' || from === 'last10') return false;
  return SCREENS[from].back?.href === hrefFor({ name: to });
}

/** An element that can take focus now: still on the page and not covered. */
function usable(element: Element | null | undefined): HTMLElement | null {
  if (!(element instanceof HTMLElement) || element === document.body) return null;
  return element.isConnected && !element.closest('[inert]') ? element : null;
}

/** Where focus goes in a screen that has just opened. */
function inScreen(view: View): HTMLElement | null {
  if (view === 'deck') return null;
  return document.querySelector<HTMLElement>('.shell .screen');
}

/** The link on the page that leads to a view. */
function linkTo(view: View): HTMLElement | null {
  const href = hrefFor(parseHash(view === 'deck' ? '#/' : `#/${view}`));
  return usable(document.querySelector(`.shell a[href="${href}"]`));
}

type Openers = Map<View, { from: View; element: HTMLElement | null }>;

/**
 * What on `view` led to `from`, however many screens on: More, then Map, then back to the deck
 * ends on the deck's More key.
 */
function openedBy(openers: Openers, from: View, view: View): HTMLElement | null {
  const seen = new Set<View>();
  let step = from;
  while (!seen.has(step)) {
    seen.add(step);
    const opened = openers.get(step);
    if (!opened) break;
    // A screen drawn again has new elements: the link to it stands in for the one that was used.
    if (opened.from === view) return usable(opened.element) ?? linkTo(step);
    step = opened.from;
  }
  // The page started part of the way in: the link to where the path begins.
  return linkTo(step);
}

export function useScreenNav(view: View): void {
  const now = useRef(view);
  now.current = view;
  const shown = useRef(view);
  /** For each view: what it was opened from, and what had focus there. */
  const openers = useRef<Openers>(new Map());

  useEffect(() => {
    let last = window.location.hash;
    mark(null);

    // Heard on the way down, before the page is drawn again: focus is still where it was.
    const onHash = () => {
      const next = window.location.hash;
      mark(hrefFor(parseHash(last)));
      const from = viewOf(last);
      const to = viewOf(next);
      last = next;
      if (from === to || closes(from, to) || openers.current.get(from)?.from === to) return;
      openers.current.set(to, { from, element: usable(document.activeElement) });
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const open = now.current;
      if (open === 'deck' || open === 'last10' || open === 'screensaver') return;
      const at = event.target as Element;
      // A field being filled in, and a box asking something, have their own use for it.
      if (at.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      closeTo(SCREENS[open].back?.href ?? hrefFor({ name: 'deck' }));
    };

    // The back key is a plain link, so it can still be opened in a new tab. So is a key that
    // stays down beside the screen it opened (More on a wide window): pressing it again closes that.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const back = (event.target as Element).closest?.(
        '.shell a.screen-back, .shell a[aria-expanded="true"]',
      );
      if (back) {
        event.preventDefault();
        closeTo(back.getAttribute('href') ?? hrefFor({ name: 'deck' }));
        return;
      }
      // A link round a list, not in it. The screensaver goes back to the list, so it is left to push.
      const link = (event.target as Element).closest?.('.shell a[href^="#/"]');
      const href = link?.getAttribute('href');
      if (!link || !href || link.closest('.sheet') || href === hrefFor({ name: 'screensaver' }))
        return;
      if (viewOf(window.location.hash) !== 'last10') return;
      event.preventDefault();
      goTo(href);
    };

    window.addEventListener('hashchange', onHash, true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('hashchange', onHash, true);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, []);

  // After the page is drawn (and after a closing sheet has let go), put focus where it belongs.
  useEffect(() => {
    const from = shown.current;
    shown.current = view;
    if (from === view || view === 'last10' || view === 'screensaver') return;
    if (openers.current.get(from)?.from !== view && !closes(from, view)) {
      inScreen(view)?.focus({ preventScroll: true });
      return;
    }
    // Going back: only if focus was left nowhere (a wide window keeps the deck in reach).
    if (usable(document.activeElement)) return;
    (openedBy(openers.current, from, view) ?? inScreen(view))?.focus();
  }, [view]);
}
