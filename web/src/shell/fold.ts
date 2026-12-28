// How a screen goes (Miles, 26 Dec 2026: "Fold back, fast"): the opening backwards, over a deck that
// is already in use. React takes the screen away at once, so focus, Back, Escape, Stop and whatever
// the screen held (the screensaver's keyboard, the wake lock) are right on the first frame. What folds
// is what is left of it: its own elements, laid back over the page where nothing can touch them.
//
// Going further in (More to the map), the old screen lies still under the new one until that has
// opened, so that the deck does not flash between the two.
import { hrefFor } from './routes';
import { SCREENS, type StackedScreen } from './screens';

/** Twice as fast as it came (`--dur-grow`). */
export const FOLD_MS = 200;
export const GROW_MS = 450;
/** `grow` in motion.css, at its two ends. */
const SLIT = 'inset(14% 8% 66% 8% round 16px)';
const OPEN = 'inset(0% 0% 0% 0% round 0px)';

type Left = { layer: HTMLElement; part: HTMLElement; name: StackedScreen; folds: boolean };
let left: Left | null = null;

function clear(): void {
  left?.layer.remove();
  left = null;
}

/** What `grow` is on: the screensaver is larger than its frame. */
const partOf = (screen: HTMLElement): HTMLElement =>
  screen.querySelector<HTMLElement>('.saver') ?? screen;

const still = (): boolean =>
  document.documentElement.dataset.motion === 'reduce' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A screen that has just opened. Asked for again while it still folds, it opens from there. */
export function opened(screen: HTMLElement, name: StackedScreen): void {
  if (!left?.folds) return;
  const from = left.name === name ? getComputedStyle(left.part).clipPath : null;
  clear();
  if (!from || from === 'none') return;
  partOf(screen).animate([{ clipPath: from }, { clipPath: OPEN }], {
    duration: GROW_MS,
    easing: 'ease-out',
  });
}

/** Everything in it that would start again from nothing once it has been off the page. */
function remember(screen: HTMLElement): () => void {
  const scrolled = [screen, ...screen.querySelectorAll<HTMLElement>('*')]
    .filter((el) => el.scrollTop || el.scrollLeft)
    .map((el) => [el, el.scrollTop, el.scrollLeft] as const);
  const times = new Map<Element, Map<string, CSSNumberish | null>>();
  const nameOf = (a: Animation) =>
    `${(a as CSSAnimation).animationName} ${(a.effect as KeyframeEffect).pseudoElement}`;
  const running = () =>
    screen.getAnimations({ subtree: true }).flatMap((a) => {
      const target = (a.effect as KeyframeEffect | null)?.target;
      return target && 'animationName' in a ? [{ a, target }] : [];
    });
  for (const { a, target } of running()) {
    if (!times.has(target)) times.set(target, new Map());
    times.get(target)?.set(nameOf(a), a.currentTime);
  }
  return () => {
    for (const [el, top, side] of scrolled) el.scrollTo({ top, left: side, behavior: 'instant' });
    for (const { a, target } of running()) {
      const time = times.get(target)?.get(nameOf(a));
      if (time != null) a.currentTime = time;
    }
  };
}

/** The boxes it lay in, empty, so that the same rules lay it in the same place. */
function boxesOf(
  screen: HTMLElement,
  shell: HTMLElement,
): { layer: HTMLElement; box: HTMLElement } {
  let layer: HTMLElement | null = null;
  let box: HTMLElement | null = null;
  for (let up = screen.parentElement; up; up = up.parentElement) {
    const copy = up.cloneNode(false) as HTMLElement;
    copy.removeAttribute('id');
    copy.removeAttribute('data-slot');
    if (layer) copy.append(layer);
    layer = copy;
    box ??= copy;
    if (up === shell) break;
  }
  return { layer: layer as HTMLElement, box: box as HTMLElement };
}

/** A screen that is about to be taken off the page. Call it while it is still there. */
export function closing(screen: HTMLElement, name: StackedScreen, to: () => string): void {
  const shell = screen.closest<HTMLElement>('.shell');
  if (!shell || typeof screen.animate !== 'function' || still()) return;
  const part = partOf(screen);
  const from = getComputedStyle(part).clipPath;
  const again = remember(screen);
  const aside = screen.querySelector('.screen-aside');
  const words = aside?.textContent ?? '';
  const { layer, box } = boxesOf(screen, shell);
  const column = Boolean(screen.closest('.shell-side')) && part === screen;
  const stop = shell.querySelector('.corner-stop:not([data-saver])')?.cloneNode(true);
  // Before the next frame, and after React has done all of it.
  queueMicrotask(() => {
    if (screen.isConnected || !shell.isConnected) return;
    clear();
    const next = shell.querySelector<HTMLElement>('.screen');
    // The same screen in another place: the window was turned or made wider.
    if (next?.getAttribute('aria-label') === screen.getAttribute('aria-label')) return;
    const folds = !next || to() === (SCREENS[name].back?.href ?? hrefFor({ name: 'deck' }));
    // Beside the deck a screen has no ground of its own, and would be read through the new one.
    if (!folds && column) return;

    layer.classList.add('shell-left');
    layer.dataset.folds = String(folds);
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    part.style.animation = 'none';
    // A `ScreenAside` is a portal, and React takes its words out by itself.
    if (aside && !aside.hasChildNodes()) aside.textContent = words;
    box.append(screen);
    // Stop is on the page all the while: over the deck's own, which the screen would cover.
    if (stop && !shell.querySelector('.corner-stop')) layer.append(stop);
    document.body.append(layer);
    again();
    left = { layer, part, name, folds };
    const mine = left;
    const over = () => {
      if (left === mine) clear();
    };
    if (folds) {
      // A fade of its own, even and over most of the way: crowded into the last three frames, as the
      // easing of the fold would have it, one frame missed is a screen cut off.
      part.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], {
        duration: FOLD_MS,
        fill: 'forwards',
      });
      part.animate([{ clipPath: from === 'none' ? OPEN : from }, { clipPath: SLIT }], {
        duration: FOLD_MS,
        easing: 'ease-in',
        fill: 'forwards',
      }).onfinish = over;
    }
    setTimeout(over, folds ? FOLD_MS * 2 : GROW_MS + 50); // a hidden tab finishes nothing
  });
}
