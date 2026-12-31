// The screensaver (screens H and O, issue #82): the signal map filling the window, the song large,
// a clock and what else is on. It opens from its keys on the strip, in More and on the map, and, on
// anything but a phone, by itself when idle (`ScreensaverWatch`, which the shell mounts). It fills
// whatever window it is in, phone or wide.
//
// It is also what a TV shows while a phone casts to it (`src/tv`, #334): there is nothing to press
// there, so it takes no keys and has no way back.
//
// A new song brings its cover up in the map's place for a while (Sleeve.tsx). While a station plays, the season
// goes by behind it all (Weather.tsx).
//
// Any touch or key goes back to where the listener was, and that first touch does nothing else.
// A tap on a station's face, or on the words in the ticker, is the exception: it tunes that station
// and the screensaver stays. So a keyboard can reach the faces too, Tab and the arrows move between
// them (and the back key) without leaving, and Enter or Space presses the one in focus.
import { type MouseEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  dayLabel,
  deviceWord,
  isSong,
  type StationRow,
  safeHref,
  sounds,
  useServerClock,
} from '../../api';
import { Key, stationMark, stationStyle, usePicture, useReducedMotion, Well } from '../../theme';
import Light from '../light';
import { goneFrom, HEADS } from '../player/gone';
import { coverOf } from '../strip/cover';
import { useTunedOnAir } from '../tuning';
import { returnAddress } from './idle';
import { type Pace, type Turns, useTurns } from './Sleeve';
import './screensaver.css';
import { Stage } from './Stage';
import { skyAt } from './sky';
import { Ticker } from './Ticker';
import { DRIFT, TV_DRIFT, useAwhile, useDeviceClock, useDrift, useWakeLock } from './timers';
import { Weather } from './Weather';
import { behind, headline, ringStyle, somethingPlays, tickerItems, titleSize } from './words';

export { IDLE_MS, ScreensaverWatch } from './idle';

/** A finger that travels this far, or rests this long, will not be followed by a click. */
const SWIPE_PX = 10;
const HOLD_MS = 600;

/** Keys that move between the faces, and which way. */
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Keys that are only ever half of a press. */
const HALVES = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

/** The Stop key the shell draws beside the back key (#237): outside this screen's own box. */
const STOP = '.corner-stop .bk-stop';

/** The next face, back key or Stop from the one in focus, going round. */
function moveFocus(root: HTMLElement, step: number): void {
  const stops = [
    ...root.querySelectorAll<HTMLElement>('[data-face], .saver-back'),
    ...document.querySelectorAll<HTMLElement>(STOP),
  ];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const from = at === -1 && step < 0 ? 0 : at;
  stops[(from + step + stops.length) % stops.length]?.focus();
}

/** What a TV's page knows better than this one: its remote is a phone, and it holds a failed station. */
export interface TvLook {
  /** The station on hand, also when it makes no sound. */
  station: StationRow | null;
  /** In place of this screen's own words. */
  title?: string;
  hint?: string;
}

export interface ScreensaverProps {
  /** On a TV: nothing to press, the edge a TV may cut kept clear, and these words. */
  tv?: TvLook;
  /** Only draw it (the bench): no keys or taps taken over, no wake lock, no way back. */
  preview?: boolean;
  /** Hold everything that moves. Default: follow "reduce motion". */
  still?: boolean;
  /** The bench: the cover up for good or in quick turns, under the sky of another moment. */
  pace?: Pace & { at?: number };
}

/** Where the back key says it goes. */
export function backLabel(address: string | null): string {
  if (address === null || address.startsWith('#/map')) return 'Back to the map';
  if (address.startsWith('#/more')) return 'Back to More';
  return address === '#/' || address === '#' ? 'Back to the deck' : 'Back';
}

/** A line with its host in the pen, like the Guide's: "with" and the rest stay the screen's. */
function penned(line: string, host: string | undefined) {
  const at = host ? line.indexOf(` with ${host}`) : -1;
  if (!host || at < 0) return line;
  const from = at + ' with '.length;
  // One box round it all: the line is a clamped -webkit-box, which would stack loose pieces.
  return (
    <span>
      {line.slice(0, from)}
      <span className="saver-host">{host}</span>
      {line.slice(from + host.length)}
    </span>
  );
}

/** Back to where the listener was, with no leftover screensaver in the Back button's way. */
function goBack(): void {
  if (returnAddress() !== null) window.history.back();
  else window.location.replace('#/map'); // the page started here: the map is where its key is
}

/** Takes over touches and keys for as long as the screensaver shows. */
function useLeaving(preview: boolean, turns: Turns) {
  const root = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number; at: number } | null>(null);
  const left = useRef(false);
  /** When the last press began: it is gone from `down` by the time of the click. */
  const pressed = useRef(0);

  // A press meant for a face or for the cover, just as the two change places, would tune a station
  // nobody chose or close the screen on somebody choosing one. It does nothing.
  const tooSoon = (at: number, target: EventTarget) =>
    at >= turns.unsure.current.from &&
    at < turns.unsure.current.until &&
    (target as Element).closest('.saver-back, .saver-ticker') === null;

  // Read when a key comes, not a reason to take the focus again.
  const mapAway = useRef(turns);
  mapAway.current = turns;

  const leave = useCallback(() => {
    if (preview || left.current) return;
    left.current = true;
    goBack();
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    left.current = false;
    // Focus comes here, so that no key reaches whatever had it underneath.
    root.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      // Keys with Ctrl, Alt or Command are the browser's own: they still do their job.
      const browsers = event.ctrlKey || event.altKey || event.metaKey;
      if (!browsers && HALVES.has(event.key)) return;
      const step = event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : STEPS[event.key];
      if (!browsers && step !== undefined && root.current) {
        event.preventDefault();
        event.stopPropagation();
        if (mapAway.current.up) mapAway.current.toMap();
        moveFocus(root.current, step);
        return;
      }
      const own = `[data-face], [data-also], .saver-back, ${STOP}`;
      const onKeyOfIts = (event.target as Element).closest?.(own);
      if (!browsers && onKeyOfIts && (event.key === 'Enter' || event.key === ' ')) {
        event.stopPropagation(); // the button's own press tunes, stops, or goes back
        return;
      }
      if (!browsers) event.preventDefault();
      event.stopPropagation();
      leave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [preview, leave]);

  // A face and the ticker tune a station: a touch on them does not close the screensaver.
  const tunes = (target: EventTarget) =>
    (target as Element).closest('[data-face], .saver-ticker') !== null;

  return {
    ref: root,
    onClickCapture: (event: MouseEvent) => {
      if (event.detail > 0 && tooSoon(pressed.current, event.target)) event.stopPropagation();
    },
    // It goes on the click, not on the touch going down: then nothing is left of the tap to land
    // on whatever is underneath.
    onClick: (event: MouseEvent) => {
      if (preview || tunes(event.target)) return;
      event.preventDefault();
      leave();
    },
    onPointerDown: (event: PointerEvent) => {
      pressed.current = Date.now();
      down.current = { x: event.clientX, y: event.clientY, at: pressed.current };
    },
    // A swipe or a long press makes no click.
    onPointerUp: (event: PointerEvent) => {
      const from = down.current;
      down.current = null;
      if (!from || tunes(event.target)) return;
      const moved = Math.hypot(event.clientX - from.x, event.clientY - from.y) > SWIPE_PX;
      if (moved || Date.now() - from.at > HOLD_MS) leave();
    },
  };
}

function Pill({ row }: { row: StationRow }) {
  const href = safeHref(row.logo);
  // The letters stand until the picture can be painted, and when it never can.
  const { ready, failed, img } = usePicture(href);
  return (
    <div className="saver-pill" style={stationStyle(row.look)}>
      <Well tone="white" className="saver-logo" aria-hidden="true">
        {ready ? null : <span>{stationMark(row.name)}</span>}
        {href && !failed ? <img src={href} alt="" hidden={!ready} {...img} /> : null}
      </Well>
      <span className="saver-name">{row.name}</span>
      <span className="saver-city">{row.city}</span>
    </div>
  );
}

export default function Screensaver({ preview = false, still, tv, pace }: ScreensaverProps) {
  const reduced = useReducedMotion();
  const held = still ?? reduced;
  /** Somebody may touch it or press a key. */
  const inHand = !preview && !tv;
  const { onAir, tuning: motion } = useTunedOnAir();
  const { stations, playing: latched, mode, switching, listener, actions } = onAir;
  const now = useServerClock(5000);
  const deviceNow = useDeviceClock();
  const [x, y] = useDrift(tv ? TV_DRIFT : DRIFT);
  // The corner Stop (#237) is outside this screen's box: it takes the same small steps from here,
  // held still or not (holding still stops the glide, not the steps).
  useEffect(() => {
    if (!inHand) return;
    const root = document.documentElement.style;
    root.setProperty('--saver-drift', `${x}px ${y}px`);
    return () => {
      root.removeProperty('--saver-drift');
    };
  }, [inHand, x, y]);
  // The screen stays lit while something plays. Ten minutes after the last of it, it may go dark.
  const wanted = useAwhile(somethingPlays(onAir));
  useWakeLock(inHand && wanted);

  // A station waiting for its first tap (#297) is not on this screen's stage.
  // Nor, on a TV that has something else to say, is one that is held without a sound.
  // One whose signal is gone neither: the same as on a TV, in the same words (src/tv/words.ts).
  const tuned = stations.find((s) => s.tuning) ?? null;
  const gone = tv || tuned ? null : goneFrom(onAir);
  const playing = latched && sounds(latched) && !tv?.title && !gone ? latched : null;
  const focus = tuned ?? playing;
  const onNow = tuned ? null : playing;
  const turns = useTurns(coverOf(onNow), onNow?.slot ?? null, pace, held);
  const skyTime = pace?.at ?? deviceNow;
  const sky = useMemo(() => skyAt(skyTime, listener), [skyTime, listener]);
  const leaving = useLeaving(!inHand, turns);
  const ring = ringStyle(focus?.look?.white ? null : (focus?.look?.hue ?? null));

  const tune = (st: StationRow) => {
    // The same rules and words as the keys (#70): one switch at a time, and say why not.
    if (mode === 'house' && switching) {
      if (switching.slot !== st.slot) actions.toast(`Switching to ${switching.name}`, 'warn');
      return;
    }
    if (!st.canPlay) {
      actions.toast(
        mode === 'house'
          ? 'The speakers are off or not answering'
          : `No stream to play for ${st.name} on this ${deviceWord()}`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  const by = onNow ? behind(onNow, now) : null;
  const title = tv?.title ?? (gone ? HEADS[gone.how] : headline(onAir, tuned !== null, onNow));
  // Under the title: the artist, in the pen since it is a person, or else how to begin.
  const artist = !tuned && onNow && isSong(onNow) ? (onNow.artist ?? '') : '';
  const tap = !tuned && !onNow && stations.length ? 'Tap a face to bring a station in' : '';
  const hint = tv ? (tv.hint ?? '') : gone?.how === 'trying' ? 'Trying again' : tap;
  const shown = tv ? tv.station : (focus ?? gone?.station ?? null);

  const clock = new Date(deviceNow);

  return (
    <div
      className="saver"
      tabIndex={-1}
      data-state={tuned ? 'tuning' : onNow ? 'playing' : 'stopped'}
      data-covering={preview ? undefined : 'true'}
      data-still={held ? 'true' : undefined}
      data-tune={motion.motion && motion.phase !== 'idle' ? motion.phase : undefined}
      data-tv={tv ? 'true' : undefined}
      inert={Boolean(tv)}
      style={ring}
      {...leaving}
    >
      <div className="saver-drift" style={{ translate: `${x}px ${y}px` }}>
        <div className="saver-light">
          <Light still={held || undefined} />
        </div>
        <p className="saver-clock">
          <time dateTime={clock.toISOString()}>
            {clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </time>
          <span>{dayLabel(deviceNow / 1000)}</span>
        </p>

        <Stage
          stations={stations}
          focus={focus}
          tuning={tuned !== null}
          tint={ring['--saver-tint']}
          listener={listener}
          still={held}
          busy={mode === 'house' && switching !== null}
          turns={turns}
          sky={sky}
          weather={focus && !held ? <Weather sky={sky} /> : null}
          onTune={tune}
        />

        <div className="saver-words">
          {shown ? <Pill row={shown} /> : null}
          <p className="saver-title" data-size={titleSize(title)}>
            <span>{title}</span>
          </p>
          {artist ? <p className="saver-hand">{artist}</p> : null}
          {hint ? <p className="saver-hint">{hint}</p> : null}
          {by && (by.who || by.show || by.next) ? (
            <div className="saver-lines">
              {by.who ? <p className="saver-who">{by.who}</p> : null}
              {by.show ? (
                <p className="saver-show">{penned(by.show, focus?.on_now?.host)}</p>
              ) : null}
              {by.next ? (
                <p className="saver-next">{penned(by.next, focus?.up_next?.host)}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <Ticker
          items={tickerItems(stations, shown?.slot ?? null)}
          still={held}
          tv={Boolean(tv)}
          onTune={(slot) => {
            const st = stations.find((s) => s.slot === slot);
            if (st) tune(st);
          }}
        />

        {tv ? null : (
          <Key className="saver-back">{backLabel(preview ? null : returnAddress())}</Key>
        )}
      </div>
    </div>
  );
}
