// Typing stirs the sleeping deck (Miles, 22 Dec 2026). One key comes up in its colour and dozes off,
// or its small screen gleams, or the sign glows faintly; and the whole deck lies a little lighter the
// more there is in the field.
//
// It goes by how much is in the field and by chance, never by which character it was and never by
// whether it is right: this module is not given the password, only its length. It paints colour and
// light only (auth.css reads --warm, --stir and --gleam), so no box moves, and it goes past React, so
// a keystroke draws nothing again.

/** At least this long between two stirs, so that nothing ever flashes 3 times in a second. */
export const STIR_GAP_MS = 340;
/** The lightest that typing alone gets the deck. Waking up is kept for the right password. */
const WARMEST = 0.32;
/** A key that has just stirred is left to sleep while this many others have their turn. */
const RESTING = 4;

/** How far from deep sleep: quick at first and then hardly more, so it marks no length as enough. */
export const warmthOf = (length: number): number =>
  length > 0 ? WARMEST * (1 - 0.75 ** length) : 0;

const swell = (name: string, peak: number): Keyframe[] => [
  { [name]: 0, easing: 'ease-out' },
  { [name]: peak, offset: 0.2, easing: 'ease-in-out' },
  { [name]: 0 },
];

export interface Stirrer {
  /** The field now holds this many characters, and whether that is because some were deleted. */
  typed(length: number, deleted?: boolean): void;
  /** Back to deep sleep: the password was wrong. */
  sleep(): void;
  /** Leave nothing behind. */
  stop(): void;
}

export function createStirrer(
  shell: HTMLElement,
  { reduced = false, chance = Math.random, now = () => performance.now() } = {},
): Stirrer {
  let length = 0;
  let last = Number.NEGATIVE_INFINITY;
  let rested: Element[] = [];

  const warm = (to: number) => shell.style.setProperty('--warm', warmthOf(to).toFixed(3));

  const play = (el: Element | null, frames: Keyframe[], duration: number) =>
    el?.animate?.(frames, { duration, id: 'stir' });

  /** The sleeping keys that can be seen: not under the panel, the keyboard or the tray's edge. */
  function inView(): Element[] {
    const top = shell.querySelector('.lock')?.getBoundingClientRect().bottom ?? 0;
    const tray = shell.querySelector('.keys-grid')?.getBoundingClientRect();
    const view = window.visualViewport;
    const bottom = Math.min(tray?.bottom ?? 0, view ? view.offsetTop + view.height : 1e9);
    const all = [...shell.querySelectorAll('.stkey:not([data-playing="true"])')];
    const seen = all.filter((key) => {
      const box = key.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      return middle > top && middle < bottom;
    });
    return seen.length ? seen : all;
  }

  function stir() {
    const what = chance();
    if (what < 0.12) {
      const sign = shell.querySelector('.shell-light');
      play(sign, [{}, { filter: 'brightness(1.55) saturate(1.5)', offset: 0.25 }, {}], 1000);
      return;
    }
    const seen = inView();
    const fresh = seen.filter((key) => !rested.includes(key));
    const from = fresh.length ? fresh : seen;
    const key = from[Math.min(from.length - 1, Math.floor(chance() * from.length))];
    if (!key) return;
    rested = [key, ...rested].slice(0, RESTING);
    if (what < 0.34) play(key.querySelector('.stkey-song'), swell('--gleam', 1), 900);
    else play(key, swell('--stir', 0.7 + 0.3 * chance()), 900 + 500 * chance());
  }

  return {
    typed(next, deleted = false) {
      const added = next - length;
      length = next;
      warm(next);
      // Deleting only lets it sink. With "reduce motion" the quiet change of colour is all there is.
      if (deleted || reduced) return;
      const at = now();
      if (at - last < STIR_GAP_MS) return;
      last = at;
      // A password manager fills in everything at once: the whole deck takes one breath.
      if (added > 1) play(shell.querySelector('.keys-grid'), swell('--stir', 0.75), 1300);
      else stir();
    },
    sleep: () => warm(0),
    stop() {
      shell.style.removeProperty('--warm');
    },
  };
}
