// The letter: a written page that rises out of the strip (or the column), can be pulled down again with a
// finger, and has the creature on it (act.ts). It covers nothing but what it lies on: no curtain, and
// every key beside it plays.
import { type PointerEvent as Press, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SCREEN_NAMES } from '../../shell/routes';
import { Key } from '../../theme';
import type { Act, Held } from './act';
import { type Layout, mouth } from './lay';
import './welcome.css';
import { ACT, CLOSE, HEAD, LINKS, MONEY, NAME, POLITE, plainly, SIGNED, STILL } from './words';

/** On its way up (`--dur-letter`), and back where it came from (`--dur-letter-out`). */
export const RISE_MS = 620;
export const OUT_MS = 270;
/** A style starts a frame after the script: it is off the page when it is down for certain, and not before. */
export const GONE_MS = OUT_MS + 60;
/** A finger that moves less than this is a tap. */
const SLOP = 6;
/**
 * Narrower than this, on a page zoomed far in: only the button stays in sight, and the links scroll with the
 * words. The column of a small phone on its side is 248 px, and has room for both.
 */
const TIGHT = 240;
/** Pulled this far down it goes, or thrown: this fast, in px a ms, and this far. */
const FAR = 80;
const THROWN = { speed: 0.5, far: 20 };

/** A screen of its own once it is built (#572, #573). Until then More, where the map and the rest are. */
const way = (name: keyof typeof LINKS): string =>
  (SCREEN_NAMES as readonly string[]).includes(name) ? `#/${name}` : '#/more';

export interface LetterProps {
  /** How many stations there are. */
  count: number;
  layout: Layout;
  /** A station plays or is tuning in. */
  live: boolean;
  /** Another screen is over the deck: nothing here can be used. */
  covered: boolean;
  /** The column has something else to show: the letter waits below. */
  tucked: boolean;
  /** The creature comes too. Without it the words are the right ones from the start. */
  creature: boolean;
  still: boolean;
  /** Put away by its button, a finger or Escape. */
  onClose(): void;
  /** And out of sight. */
  onGone(): void;
  /** For the bench: held half way up, or in the middle of the correction. */
  held?: 'arriving' | Held;
}

/** How far down the paper is drawn at this moment, in px. */
function lowered(el: HTMLElement): number {
  const down = /matrix\(.*, ([-\d.]+)\)/.exec(getComputedStyle(el).transform)?.[1];
  return Number(down ?? 0);
}

export function Letter({
  count,
  layout,
  live,
  covered,
  tucked,
  creature,
  still,
  onClose,
  onGone,
  held,
}: LetterProps) {
  const layer = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [risen, setRisen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [written, setWritten] = useState(!creature);
  const [tight, setTight] = useState(false);
  /** The creature cannot come after all: the letter is whole without it. */
  const [alone, setAlone] = useState(false);
  const act = useRef<Act | null>(null);
  const calls = useRef({ onClose, onGone });
  calls.current = { onClose, onGone };

  // Where it comes out. The strip grows as a station starts, so this follows it on every frame.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tight` moves the links, so it is measured again
  useLayoutEffect(() => {
    const [box, out, page, text] = [layer.current, opening.current, sheet.current, words.current];
    const room = box?.parentElement;
    if (!box || !out || !page || !text || !room) return;
    let width = 0;
    const place = () => {
      const at = mouth(room, layout, live);
      if (!at) return;
      const from = box.getBoundingClientRect();
      out.style.left = `${at.left - from.left}px`;
      out.style.top = `${at.top - from.top}px`;
      out.style.width = `${at.width}px`;
      out.style.height = `${at.height}px`;
      out.style.setProperty('--most', `${at.most}px`);
      setTight(at.width > 0 && at.width < TIGHT);
      page.toggleAttribute('data-scrolls', text.scrollHeight > text.clientHeight + 2);
      // The lines break elsewhere: there is no word left where the creature goes.
      if (width && width !== at.width) act.current?.over();
      width = at.width;
    };
    place();
    window.addEventListener('resize', place);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    for (const el of ['.shell-strip', '.shell-tray', '.shell-side']) {
      const part = room.querySelector(el);
      if (part) watch?.observe(part);
    }
    watch?.observe(page);
    return () => {
      window.removeEventListener('resize', place);
      watch?.disconnect();
    };
  }, [layout, live, tight]);

  // Up it comes: it has to have been drawn below once, for a transition to have a start.
  useLayoutEffect(() => {
    sheet.current?.getBoundingClientRect();
    setRisen(true);
  }, []);

  // The creature, once the paper is there.
  const acting = creature && held !== 'arriving';
  useEffect(() => {
    if (!acting) return;
    let left = false;
    const timer = setTimeout(
      async () => {
        const { perform } = await import('./act').catch(() => ({ perform: null }));
        const [on, text] = [stage.current, words.current];
        const wrong = text?.querySelector<HTMLElement>('.welcome-wrong');
        if (left || !on || !text || !wrong) return;
        const right = [...text.querySelectorAll<HTMLElement>('.welcome-right > span')];
        // Its code did not come, on a bad line, or its last word is out of sight, below the edge.
        const foot = (el?: HTMLElement) => el?.getBoundingClientRect().bottom ?? 0;
        if (!perform || foot(right.at(-1)) > foot(text) + 4) {
          setWritten(true);
          return setAlone(true);
        }
        act.current = perform(
          { stage: on, wrong, right },
          { still, held, onWritten: () => setWritten(true) },
        );
      },
      still || held ? 0 : RISE_MS,
    );
    return () => {
      left = true;
      clearTimeout(timer);
      act.current?.remove();
      act.current = null;
    };
  }, [acting, still, held]);

  // Something else is looked at: whoever comes back finds the letter as it should be.
  useEffect(() => {
    if (covered) act.current?.over();
  }, [covered]);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => calls.current.onGone(), still ? 0 : GONE_MS);
    return () => clearTimeout(timer);
  }, [closing, still]);

  const close = () => {
    if (closing) return;
    setClosing(true);
    calls.current.onClose();
    // A keyboard that was on the letter goes on at the first station.
    if (sheet.current?.contains(document.activeElement)) {
      const first = layer.current?.parentElement?.querySelector<HTMLElement>('.stkey');
      first?.focus({ preventScroll: true });
    }
  };
  const closeNow = useRef(close);
  closeNow.current = close;

  const inUse = !covered && !tucked && !closing;
  useEffect(() => {
    if (!inUse || held) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeNow.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inUse, held]);

  // ---- pulled down with a finger ----

  const pull = useRef<{
    id: number;
    /** Where the finger was when the paper came along, and how far down that was. */
    from: number;
    was: number;
    by: number;
    moving: boolean;
    last: { y: number; t: number };
    speed: number;
  } | null>(null);
  /** The click that ends a pull is no press of what is under it. */
  const pulled = useRef(false);

  const onPointerDown = (event: Press<HTMLElement>) => {
    pulled.current = false;
    if (event.button !== 0 || closing || pull.current) return;
    // A long letter on a short phone is scrolled there; the rest of the paper is still to pull at.
    const scrolls = sheet.current?.hasAttribute('data-scrolls');
    if (scrolls && words.current?.contains(event.target as Node)) return;
    const y = event.clientY;
    const last = { y, t: event.timeStamp };
    pull.current = { id: event.pointerId, from: y, was: 0, by: 0, moving: false, last, speed: 0 };
  };

  const onPointerMove = (event: Press<HTMLElement>) => {
    const [mine, page] = [pull.current, sheet.current];
    if (!mine || !page || mine.id !== event.pointerId) return;
    // A mouse let go beside the paper, before the paper had hold of it: nobody pulls any more.
    if (!(event.buttons & 1)) return onPointerUp(event);
    const y = event.clientY;
    if (!mine.moving) {
      if (Math.abs(y - mine.from) < SLOP) return;
      // Caught wherever it is, on its way up too.
      mine.moving = true;
      mine.from = y;
      mine.was = lowered(page);
      page.dataset.held = '';
      delete page.dataset.back;
      page.setPointerCapture?.(event.pointerId);
    }
    const time = event.timeStamp - mine.last.t;
    if (time > 0) mine.speed = (y - mine.last.y) / time;
    mine.last = { y, t: event.timeStamp };
    mine.by = Math.max(-SLOP, mine.was + y - mine.from);
    page.style.transform = `translateY(${mine.by}px)`;
  };

  const onPointerUp = (event: Press<HTMLElement>) => {
    const [mine, page] = [pull.current, sheet.current];
    if (!mine || !page || mine.id !== event.pointerId) return;
    pull.current = null;
    if (!mine.moving) return;
    pulled.current = true;
    // From where it is, by the transition of wherever it goes now.
    delete page.dataset.held;
    page.style.removeProperty('transform');
    const thrown = mine.speed > THROWN.speed && mine.by > THROWN.far;
    if (event.type === 'pointerup' && (mine.by > FAR || thrown)) close();
    else page.dataset.back = '';
  };

  const links = (['stations', 'changes'] as const).map((name) => (
    <a key={name} className="welcome-link" href={way(name)} draggable={false}>
      {LINKS[name]}
    </a>
  ));
  const down = closing || tucked;
  return (
    <div className="welcome" ref={layer} inert={!inUse}>
      <div className="welcome-mouth" ref={opening} data-layout={layout}>
        <section
          className="welcome-sheet"
          ref={sheet}
          aria-label={NAME}
          data-at={held === 'arriving' ? 'held' : down ? 'out' : risen ? 'here' : 'below'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={(event) => {
            // A key pressed on the button has no pull before it (`detail` counts a pointer's clicks).
            if (!pulled.current || event.detail === 0) return;
            pulled.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <div className="welcome-paper">
            <div
              className="welcome-words"
              ref={words}
              data-written={written || undefined}
              onScroll={() => act.current?.over()}
            >
              {/* A search engine may quote the plain sentence, and not a jab without the rest of it. */}
              <div data-nosnippet="">
                <h2>{HEAD}</h2>
                <p>
                  {POLITE.begins}{' '}
                  {/* For the eyes only: many screen readers do not say that words are struck out. */}
                  <span className="welcome-wrong" aria-hidden="true">
                    {POLITE.wrong}
                    <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
                      <path vectorEffect="non-scaling-stroke" d="M0 13Q24 7 50 11T100 9" />
                    </svg>
                  </span>{' '}
                  <span className="welcome-right">
                    {POLITE.right.split(' ').flatMap((word, i) => [
                      i ? ' ' : null,
                      // biome-ignore lint/suspicious/noArrayIndexKey: the words of one sentence, which never changes
                      <span key={i}>{word}</span>,
                    ])}
                  </span>
                </p>
              </div>
              <p>{plainly(count)}</p>
              <p>{MONEY}</p>
              {SIGNED ? <p className="welcome-signed">{SIGNED}</p> : null}
              {tight ? <div className="welcome-links">{links}</div> : null}
            </div>
            <div className="welcome-foot">
              {tight ? null : links}
              <Key className="welcome-close" depth="flat" onClick={close}>
                {CLOSE}
              </Key>
            </div>
          </div>
          {creature && !alone ? (
            <div
              className="welcome-stage"
              ref={stage}
              role="img"
              aria-label={still ? STILL : ACT}
              data-nosnippet=""
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
