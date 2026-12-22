import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
} from 'react';
import { type StationRow, safeHref } from '../../api';
import { Key, Readout, stationMark, usePicture, Well } from '../../theme';
import { Tree } from './Tree';
import { ems, nameEms, shortName, showOn, showsListeners, songBox, spokenName } from './what';

/** How long a finger rests on a key before it counts as a long press. */
export const LONG_PRESS_MS = 500;
/** How far the finger may drift (px) before it is a scroll or a swipe, not a long press. */
export const LONG_PRESS_SLOP = 10;

export interface StationKeyProps {
  station: StationRow;
  /** A tap, or Enter. */
  onTune: (station: StationRow) => void;
  /** A long press, or Shift+Enter: show that station's last songs without tuning to it. */
  onLast10: (station: StationRow) => void;
  /** The id of the one hidden sentence that says the key has this second action. */
  hintId?: string;
  /** The tuning-in motion on this key (#81): `tuning`, `waiting` or `locking`. */
  tune?: string;
  /** The house is switching station: this key waits its turn, and looks as it always does. */
  waiting?: boolean;
  /** The hosted site is locked (features/auth): in its place, out of reach of Tab. */
  asleep?: boolean;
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
  const { station: st, onTune, onLast10, hintId, tune, waiting, asleep } = props;
  const box = songBox(st);
  const tree = st.badges?.some((badge) => badge.id === 'christmas') ?? false;
  const programme = box.kind === 'programme';
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const kind = useRef<string>('mouse');

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  // A key that goes away mid-press must not open Last 10 afterwards.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cancel only touches refs
  useEffect(() => cancel, []);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    cancel();
    fired.current = false;
    kind.current = e.pointerType || 'mouse';
    start.current = { x: e.clientX ?? 0, y: e.clientY ?? 0 };
    timer.current = setTimeout(() => {
      timer.current = null;
      fired.current = true;
      onLast10(st);
    }, LONG_PRESS_MS);
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const from = start.current;
    if (!from || !timer.current) return;
    if (Math.hypot((e.clientX ?? 0) - from.x, (e.clientY ?? 0) - from.y) > LONG_PRESS_SLOP) {
      cancel();
    }
  };

  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (fired.current) {
      // The press that opened Last 10 must not also tune.
      fired.current = false;
      e.preventDefault();
      return;
    }
    onTune(st);
  };

  const keydown = (e: KeyboardEvent<HTMLButtonElement>) => {
    fired.current = false;
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault(); // no click: Shift+Enter is the long press, not a tap
      onLast10(st);
    }
  };

  const lamp = st.tuning ? 'tuning' : st.playing ? 'on' : 'off';
  // Washed out only when it truly cannot play (a switched-off streamer, no stream address). While
  // another switch is underway the key looks normal and a tap says why it waits.
  const unplayable = !st.canPlay && !st.playing && !st.tuning && !waiting;

  return (
    <Key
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
      data-playing={String(st.playing)}
      data-tuning={String(st.tuning)}
      data-stale={String(st.stale)}
      data-tune={tune}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => {
        // A touch long press must not pop the phone's own menu, and a mouse right-click on a
        // key has nothing useful to offer either.
        if (kind.current !== 'mouse' || fired.current) e.preventDefault();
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
          {box.main}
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
