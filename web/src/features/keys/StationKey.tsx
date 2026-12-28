import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
} from 'react';
import { type StationRow, safeHref, sounds, wearsTree } from '../../api';
import { Key, Readout, stationMark, usePicture, Well } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import type { Slip } from '../last10/slip';
import { useCarryOn } from '../tuning';
import { onATurningDial } from './dial';
import { Tree } from './Tree';
import { onAMovingTray } from './tray';
import { ems, nameEms, shortName, showOn, showsListeners, songBox, spokenName } from './what';

/** How long a finger rests on a key before it counts as a long press. */
export const LONG_PRESS_MS = 500;
/** How far the finger may drift (px) before it is a scroll or a swipe, not a long press. */
export const LONG_PRESS_SLOP = 10;
/** A press longer than this is no tap: the paper is on its way out by then, and it does not tune. */
export const TAP_MS = 300;
/** The little buzz on a phone when the hold is done. */
const BUZZ_MS = 12;
/** A click comes this soon after its finger lifts, or not at all. */
const CLICK_AFTER_MS = 400;

/** Its shiver, when the tuning is over: it settles upright from however far it leaned. */
const UPRIGHT_MS = 150;
const SHIVER = { '': ['rotate'] };

export interface StationKeyProps {
  station: StationRow;
  /** A tap, or Enter. */
  onTune: (station: StationRow) => void;
  /** A long press, or Shift+Enter: show that station's last songs without tuning to it. */
  onLast10: (station: StationRow, slip?: Slip) => void;
  /** The paper for a press on this key, still inside it (last10/slip.ts). */
  slipFor?: (station: StationRow, key: HTMLElement) => Slip;
  /** Held too long for a tap: its last songs will be wanted. */
  onMeant?: (station: StationRow) => void;
  /** The id of the one hidden sentence that says the key has this second action. */
  hintId?: string;
  /** The tuning-in motion on this key (#81): `tuning`, `waiting` or `locking`. */
  tune?: string;
  /** The house is switching station: this key waits its turn, and looks as it always does. */
  waiting?: boolean;
  /** The hosted site is locked (features/auth): in its place, out of reach of Tab. */
  asleep?: boolean;
}

/** The press that is on the key now. */
interface Press {
  /** When the finger came down, by its own event: a busy page hears of it late. */
  at: number;
  x: number;
  y: number;
  slip: Slip | undefined;
  timers: ReturnType<typeof setTimeout>[];
  /** Stops listening for a scroll. */
  over: AbortController;
}

/** The logo square: the station's own logo once it can be painted, else its drawn mark. */
function Logo({ logo, name }: { logo: string; name: string }) {
  const src = safeHref(logo);
  const { ready, failed, img } = usePicture(src);
  return (
    <Well tone="white" as="span" className="stkey-logo" aria-hidden="true">
      {ready ? null : (
        <span className="stkey-mark" data-mark="true" data-len={stationMark(name).length}>
          {stationMark(name)}
        </span>
      )}
      {src !== null && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          data-loaded={String(ready)}
          {...img}
        />
      ) : null}
    </Well>
  );
}

/**
 * One station: a deep key with its logo, name, city, lamp, listener bubble and song box.
 *
 * Hooks for the tuning-in show (#81), all on the key's own element:
 *   data-station (the slot number), data-playing, data-tuning, data-stale   "true" or "false"
 *   .stkey-lamp[data-lamp="off|on|tuning"]             the lamp (a ring ::after is free to use)
 * A key that is being tuned stays latched (it drops at once); the lamp turns amber.
 */
export function StationKey(props: StationKeyProps) {
  const { station: st, onTune, onLast10, slipFor, onMeant, hintId, tune, waiting, asleep } = props;
  const box = songBox(st);
  const tree = wearsTree(st);
  const programme = box.kind === 'programme';
  const press = useRef<Press | null>(null);
  /** This press did something else than a tap, so the click that may follow does not tune. */
  const spent = useRef(false);
  const kind = useRef<string>('mouse');

  const self = useRef<HTMLButtonElement>(null);
  useCarryOn(self, tune, UPRIGHT_MS, SHIVER);

  /** The key is not being held any more. Says which press that was. */
  const letGo = () => {
    const was = press.current;
    press.current = null;
    for (const timer of was?.timers ?? []) clearTimeout(timer);
    was?.over.abort();
    return was;
  };
  /** It was no hold: its paper drops back into the key. */
  const giveUp = () => letGo()?.slip?.drop();

  // A key that goes away mid-press must not open Last 10 afterwards.
  // biome-ignore lint/correctness/useExhaustiveDependencies: giveUp only touches refs
  useEffect(() => () => void giveUp(), []);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    readySound();
    giveUp();
    kind.current = e.pointerType || 'mouse';
    const key = e.currentTarget;
    // On a turning dial (#470), or a tray that is still scrolling (#506), no paper peeks out, nothing
    // is asked for and no hold is counted. A tap still tunes where the dial takes it for one; on a
    // tray it only stops it.
    const stops = onAMovingTray(key, e.nativeEvent);
    spent.current = stops;
    const turning = stops || onATurningDial(e.nativeEvent);
    const slip = turning ? undefined : slipFor?.(st, key);
    slip?.hold();
    const over = new AbortController();
    press.current = {
      at: e.timeStamp,
      x: e.clientX,
      y: e.clientY,
      slip,
      over,
      timers: turning
        ? []
        : [
            setTimeout(() => onMeant?.(st), TAP_MS),
            setTimeout(() => {
              letGo(); // and the paper is the sheet's now
              spent.current = true;
              key.dispatchEvent(new Event('held', { bubbles: true })); // the dial lets go (dial.ts)
              if (kind.current !== 'mouse') navigator.vibrate?.(BUZZ_MS);
              // Where focus goes back to. A touch has not put it there.
              key.focus({ preventScroll: true });
              onLast10(st, slip);
            }, LONG_PRESS_MS),
          ],
    };
    const scrolled = (scroll: Event) => {
      const { target } = scroll;
      if (!(target as Node).contains(key)) return;
      // The dial's last pixels, as this finger came down (dial.ts): no swipe.
      if (target instanceof HTMLElement && target.dataset.landing) return;
      spent.current = true;
      giveUp();
    };
    document.addEventListener('scroll', scrolled, { capture: true, signal: over.signal });
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const from = press.current;
    if (!from) return;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > LONG_PRESS_SLOP) {
      // A finger that slides off or scrolls has not pressed the key. A mouse may wander on it.
      if (kind.current !== 'mouse') spent.current = true;
      giveUp();
    }
  };

  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const was = letGo();
    if (was && e.timeStamp - was.at > TAP_MS) spent.current = true;
    was?.slip?.drop(!spent.current);
    // The click comes right after this, or never: a later one is another press.
    if (spent.current) {
      setTimeout(() => {
        if (!press.current) spent.current = false;
      }, CLICK_AFTER_MS);
    }
  };

  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (spent.current) {
      spent.current = false;
      e.preventDefault();
      return;
    }
    // Only here: a hold, a slide and a scroll past never get this far.
    playSound('key');
    onTune(st);
  };

  const keydown = (e: KeyboardEvent<HTMLButtonElement>) => {
    spent.current = false;
    // Enter held down is one press, not a row of them.
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault(); // no click: Shift+Enter is the long press, not a tap
      if (!e.repeat) onLast10(st, slipFor?.(st, e.currentTarget));
    }
  };

  // A station waiting for its first tap (#297) is down, and neither lit nor glowing.
  const playing = sounds(st);
  const lamp = st.tuning ? 'tuning' : playing ? 'on' : 'off';
  // Washed out only when it truly cannot play (a switched-off streamer, no stream address). While
  // another switch is underway the key looks normal and a tap says why it waits.
  const unplayable = !st.canPlay && !st.playing && !st.tuning && !waiting;

  return (
    <Key
      ref={self}
      depth="deep"
      station={st.look}
      latched={st.playing || st.tuning}
      className="stkey"
      tabIndex={asleep ? -1 : undefined}
      aria-label={spokenName(st)}
      aria-describedby={hintId}
      aria-keyshortcuts="Shift+Enter"
      aria-disabled={unplayable ? true : undefined}
      aria-busy={st.tuning ? true : undefined}
      data-station={st.slot}
      data-playing={String(playing)}
      data-tuning={String(st.tuning)}
      data-stale={String(st.stale)}
      data-tune={tune}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onTouchEnd={(e) => {
        // By now the sheet lies under this finger. Without this the browser makes a click of it
        // there, on whatever it lifts from: Save, or Share.
        if (spent.current && e.cancelable) e.preventDefault();
      }}
      onPointerCancel={giveUp}
      onPointerLeave={giveUp}
      onContextMenu={(e) => {
        // A touch long press must not pop the phone's own menu, and a mouse right-click on a
        // key has nothing useful to offer either.
        if (kind.current !== 'mouse' || spent.current) e.preventDefault();
      }}
      onClick={click}
      onKeyDown={keydown}
    >
      <span className="stkey-top">
        <Logo key={st.logo} logo={st.logo} name={st.name} />
        <span
          className="stkey-name"
          style={
            {
              '--ems-one': ems(shortName(st.name)),
              '--ems': nameEms(shortName(st.name)),
            } as CSSProperties
          }
        >
          {shortName(st.name)}
        </span>
      </span>
      <span className="stkey-where">
        <span className="stkey-city">{st.city}</span>
        <i className="stkey-lamp" data-lamp={lamp} aria-hidden="true" />
      </span>
      <span className="stkey-show">{showOn(st)}</span>
      <Well as="span" className="stkey-song" data-kind={box.kind} data-stale={String(st.stale)}>
        <Readout tone={programme ? 'cream' : 'green'} className="stkey-main">
          <span className="stkey-text">{box.main}</span>
        </Readout>
        {box.sub ? (
          <Readout tone={programme ? 'sand' : 'teal'} className="stkey-sub">
            {box.sub}
          </Readout>
        ) : null}
        {box.note ? <span className="stkey-note">{box.note}</span> : null}
      </Well>
      {tree ? <Tree /> : null}
      {showsListeners(st) ? (
        <span className="stkey-count" aria-hidden="true">
          {st.listeners}
        </span>
      ) : null}
    </Key>
  );
}
