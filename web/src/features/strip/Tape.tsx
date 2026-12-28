// The cover, taped up large over the page (#239). It is lifted out of the box in the strip, and goes
// back into it. Only transforms move, and the page is measured once for each flight.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../../theme';
import type { Cover } from './cover';

/** On its way up; the strips of tape go on as it lands (cover.css). */
const FLY_MS = 460;
/** The tape comes off first (--dur-tape-off), then it goes home. */
export const OFF_MS = 130;
const HOME_MS = 340;
/** Half of --dur-tape-on: from here on a strip is as good as on. */
export const STUCK_MS = 80;
/** When the first strip goes on, where it says nothing else (cover.css), in s. */
export const LATE_S = 0.4;
/** Everything, from the tap to the cover being back in the box. */
export const GONE_MS = OFF_MS + HOME_MS;
/** A picture that is slow to decode a second time does not hold up the answer to a tap. */
const PAINT_MS = 250;

export type TapePhase = 'on' | 'coming-off';

/** The browser's own Back and Escape for a thing that lies over the page. Chrome has it. */
interface Watcher {
  onclose: (() => void) | null;
  destroy(): void;
}

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function Tape({
  cover,
  phase,
  home,
  onTake,
  onGone,
}: {
  cover: Cover;
  phase: TapePhase;
  /** The box. Empty when the strip has none: after Stop, or while Play stands there. */
  home: RefObject<HTMLDivElement | null>;
  /** It should come down. */
  onTake: () => void;
  /** It is back. */
  onGone: () => void;
}) {
  const still = useReducedMotion();
  const card = useRef<HTMLButtonElement>(null);
  const flight = useRef<Animation | null>(null);
  /** When it left the box. Null: it has not yet. */
  const left = useRef<number | null>(null);
  const [lifted, setLifted] = useState(false);
  // The picture before this one stays under it while it comes up. Settled before the browser paints, or
  // the new one would show whole for a frame first.
  const [under, setUnder] = useState<string | null>(null);
  const last = useRef(cover.src);
  useLayoutEffect(() => {
    if (last.current === cover.src) return;
    setUnder(last.current);
    last.current = cover.src;
  }, [cover.src]);
  const calls = useRef({ onTake, onGone });
  calls.current = { onTake, onGone };

  /** What puts the card, laid out in its place, exactly over the box. */
  const atHome = (): string | null => {
    const from = home.current?.getBoundingClientRect();
    const el = card.current;
    if (!from?.width || !el) return null;
    const to = el.getBoundingClientRect();
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    const tilt = getComputedStyle(el).getPropertyValue('--tilt').trim() || '0deg';
    // Straightened first: its tilt (`rotate`) comes before the transform, and would turn the way too.
    return `rotate(calc(-1 * ${tilt})) translate(${x}px, ${y}px) scale(${from.width / el.offsetWidth})`;
  };

  /** Takes back a flight that has not begun. */
  const calledOff = useRef(() => {});

  // Up: once the picture can be painted, so what leaves the box is the cover and not a blank.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the one time it goes up
  useEffect(() => {
    let live = true;
    const go = () => {
      if (!live) return;
      live = false;
      left.current = performance.now();
      const start = still ? null : atHome();
      if (start && card.current?.animate) {
        flight.current = card.current.animate(
          [
            { transform: start, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
            { transform: 'scale(1.05)', offset: 0.8, easing: 'ease-in' },
            { transform: 'none' },
          ],
          { duration: FLY_MS, fill: 'backwards' },
        );
      }
      home.current?.setAttribute('data-empty', 'true');
      setLifted(true);
    };
    const timer = setTimeout(go, PAINT_MS);
    const img = card.current?.querySelector('img');
    void img?.decode?.().then(go, go);
    calledOff.current = () => {
      live = false;
      clearTimeout(timer);
    };
    return () => {
      calledOff.current();
      home.current?.removeAttribute('data-empty');
    };
  }, []);

  // Home: from where it hangs, or from wherever it had come to.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is the phase that starts it
  useLayoutEffect(() => {
    if (phase !== 'coming-off') return;
    const el = card.current;
    if (el?.contains(document.activeElement))
      home.current?.querySelector<HTMLElement>('.strip-tap')?.focus({ preventScroll: true });
    calledOff.current();
    if (left.current === null) {
      // Tapped twice before the picture could be painted: it never left.
      const timer = setTimeout(() => calls.current.onGone(), 0);
      return () => clearTimeout(timer);
    }
    const flying = !still && flight.current?.playState === 'running';
    if (!still && el?.animate) {
      const from = getComputedStyle(el).transform;
      flight.current?.cancel(); // so that what is measured is its place, not where it has come to
      // A strip that is not on yet does not come off.
      const since = performance.now() - left.current;
      for (const strip of el.querySelectorAll<HTMLElement>('.tape')) {
        const late =
          Number.parseFloat(getComputedStyle(strip).getPropertyValue('--late')) || LATE_S;
        if (since < late * 1000 + STUCK_MS) strip.style.visibility = 'hidden';
      }
      // The box is under the dial while another station is tuned: then it falls, and lands on nothing.
      const covered = home.current?.closest('.strip')?.getAttribute('data-state') === 'tuning';
      const end = covered ? null : atHome();
      el.animate(
        end
          ? [{ transform: from, easing: 'cubic-bezier(0.5, 0, 0.5, 1)' }, { transform: end }]
          : [
              { transform: from, opacity: 1, easing: 'ease-in' },
              { transform: `translateY(24px) ${from === 'none' ? '' : from}`, opacity: 0 },
            ],
        { duration: HOME_MS, delay: flying ? 0 : OFF_MS, fill: 'both' },
      );
    }
    const timer = setTimeout(() => calls.current.onGone(), still ? 0 : flying ? HOME_MS : GONE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // What takes it down besides a tap on it: Escape, Back, another screen, and a keyboard that has gone
  // to something under it.
  useEffect(() => {
    if (phase !== 'on') return;
    const take = () => calls.current.onTake();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      take();
    };
    const onFocus = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement) || !card.current || card.current.contains(target))
        return;
      if (home.current?.contains(target) || !target.matches(':focus-visible')) return;
      if (overlap(target.getBoundingClientRect(), card.current.getBoundingClientRect())) take();
    };
    const Watch = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher;
    const back = Watch ? new Watch() : null;
    if (back) back.onclose = take;
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    window.addEventListener('hashchange', take);
    return () => {
      if (back) {
        back.onclose = null;
        back.destroy();
      }
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      window.removeEventListener('hashchange', take);
    };
  }, [phase, home]);

  return (
    <button
      ref={card}
      type="button"
      className="taped"
      data-lifted={lifted ? 'true' : undefined}
      data-phase={phase}
      aria-label={`Take the cover down: ${cover.song}`}
      onClick={onTake}
    >
      <span className="taped-art">
        {under ? <img key={under} src={under} alt="" referrerPolicy="no-referrer" /> : null}
        <img
          key={cover.src}
          src={cover.src}
          alt=""
          decoding="sync"
          referrerPolicy="no-referrer"
          data-over={under ? 'true' : undefined}
        />
      </span>
      <i className="tape" />
      <i className="tape" />
      <i className="tape" />
    </button>
  );
}
