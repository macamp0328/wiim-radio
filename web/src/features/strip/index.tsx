import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import {
  type CastView,
  deviceWord,
  heldQuiet,
  isSong,
  LOCAL_SLOT,
  type StationRow,
  songProgress,
  useServerClock,
  whereLine,
} from '../../api';
import { CastName, Key, Led, Panel, PlayIcon, stationStyle, useReducedMotion } from '../../theme';
import { TuningSweep, useCatchingUp, useTunedOnAir } from '../tuning';
import { CoverBox, useHandOn } from './CoverBox';
import { type Cover, coverOf, useBox } from './cover';
import { Tape, type TapePhase } from './Tape';
import './strip.css';
import './cover.css';
import {
  announcement,
  CATCHING_UP,
  footLine,
  noSpeakers,
  type StripState,
  timeText,
} from './words';

export interface StripProps {
  /**
   * What is drawn over the strip's content while it tunes, and while it locks on, out of the way
   * of taps. Left out, the dial sweep of #81 (`TuningSweep`). The strip also says
   * `data-state="tuning"` on itself.
   */
  sweep?: ReactNode;
  /** The Screensaver key at the strip's foot. Left out only where the page already has one. */
  saverKey?: boolean;
}

/**
 * The now-playing strip: what is on, how far through the song, the stream's quality and the show
 * line at its foot, with the Screensaver key at the end of it. A tap opens the station's Last 10; a
 * tap on the key, or on the logo, the screensaver. Folds when nothing plays, and opens again when
 * something does. While This phone is paused the logo's square is a Play key. The square turns to the
 * cover of the song when there is one (CoverBox.tsx), and a tap tapes that up large (Tape.tsx).
 */
export default function Strip({ sweep, saverKey = true }: StripProps) {
  const { onAir, tuning: motion } = useTunedOnAir();
  const { stations, playing, actions } = onAir;
  const tuning = stations.find((s) => s.tuning) ?? null;
  const row = tuning ?? playing;
  const state: StripState = tuning
    ? 'tuning'
    : playing
      ? 'playing'
      : !onAir.ready
        ? 'loading'
        : noSpeakers(onAir)
          ? 'quiet'
          : 'stopped';

  // Progress is measured by the server's clock, never the phone's.
  // It only needs to tick while a song plays: a folded strip has no bar to move.
  const ticking = Boolean(playing || tuning);
  const now = useServerClock(ticking ? 1000 : 60_000);

  // What played last, to say so when it is folded away. Nothing on a fresh page.
  const lastName = useRef<string | null>(null);
  // Only a station that really played counts: a switch that is cancelled while tuning is not it.
  // A page come back to stopped says which station it kept (#297).
  const last = playing?.name ?? lastName.current ?? onAir.last;
  useEffect(() => {
    if (playing) lastName.current = playing.name;
  }, [playing]);

  // This phone, or its TV, holding its station without a sound: there is nothing to measure, and Play is wanted.
  const paused = state === 'playing' && heldQuiet(onAir);

  // The deck's only: a map's strip keeps the logo.
  const still = useReducedMotion();
  const square = useRef<HTMLDivElement>(null);
  const [taped, setTaped] = useState<{ cover: Cover; phase: TapePhase } | null>(null);
  const box = useBox(
    row && !paused ? row : null,
    saverKey && state === 'playing' ? coverOf(row) : null,
    { off: taped !== null, still },
  );
  // Song after song it stays up, and shows the one you hear. With no cover to show, it comes down.
  const up = taped?.phase === 'on';
  const shows = box.goal?.kind === 'cover' ? box.goal : null;
  const showsId = shows?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a cover is known by its id
  useEffect(() => {
    if (up) setTaped((t) => t && (shows ? { ...t, cover: shows } : { ...t, phase: 'coming-off' }));
  }, [up, showsId]);
  const takeDown = () => setTaped((t) => t && { ...t, phase: 'coming-off' });

  const catching = useCatchingUp() && state === 'playing';
  const says = announcement(state, row, paused, catching);

  return (
    <>
      <Panel
        // A new box when the first answer comes, so that it takes its height at once. Opening and
        // folding are for a real change, not for the page loading.
        key={state === 'loading' ? 'loading' : 'known'}
        tone="strip"
        as="section"
        className="strip"
        data-state={state}
        data-tune={
          motion.motion && motion.phase !== 'idle' && motion.phase !== 'failing'
            ? motion.phase
            : undefined
        }
        data-saver={saverKey ? 'true' : undefined}
        aria-label="Now playing"
        style={stationStyle(row?.look)}
      >
        {/* Polite, and the words stay the same for a whole song, so it speaks once per song. No role="status": the shell's one toast owns that role. */}
        <span
          className="visually-hidden"
          aria-live="polite"
          aria-atomic="true"
          data-slot="strip-announce"
        >
          {says}
        </span>
        {row && (state === 'playing' || state === 'tuning') ? (
          <Filled
            row={row}
            state={state}
            now={now}
            saverKey={saverKey}
            catching={catching}
            square={(focus) => (
              <CoverBox
                focus={focus}
                box={box}
                up={up}
                place={square}
                onTap={() => {
                  if (up) takeDown();
                  else if (shows && !taped) setTaped({ cover: shows, phase: 'on' });
                }}
              />
            )}
            // On a TV the line that says so needs the room.
            quality={
              onAir.place === 'tv'
                ? ''
                : (onAir.place !== 'house' && row.page_quality) || row.quality
            }
            play={paused ? () => void actions.resumePhone() : null}
            tv={onAir.place === 'tv' ? onAir.cast : null}
          />
        ) : state === 'quiet' ? (
          <div className="strip-quiet">
            <Led tone="off" size={13} />
            <span>No speakers are on</span>
          </div>
        ) : state === 'loading' ? null : (
          <div className="strip-idle">
            <Led tone="off" size={13} />
            <span>
              {onAir.cast.status === 'failed'
                ? `${onAir.cast.name} did not play`
                : 'Nothing playing'}
            </span>
            {onAir.place === 'tv' ? (
              <OnTv cast={onAir.cast} />
            ) : last ? (
              <span>Last: {last}</span>
            ) : null}
          </div>
        )}
        {/* The way into the screensaver, by name, in every state and in one place (#196). */}
        {saverKey ? (
          <a className="strip-key" href="#/screensaver">
            <span>Screensaver</span>
          </a>
        ) : null}
        <div className="strip-sweep" data-slot="strip-sweep">
          {state === 'tuning' || motion.phase === 'locking' || motion.phase === 'failing'
            ? (sweep ?? <TuningSweep />)
            : null}
        </div>
      </Panel>
      {taped ? (
        <Tape
          cover={taped.cover}
          phase={taped.phase}
          home={square}
          onTake={takeDown}
          onGone={() => setTaped(null)}
        />
      ) : null}
    </>
  );
}

/** Where the sound is while a TV has it (#334), and the way to its key in More. */
function OnTv({ cast }: { cast: CastView }) {
  return (
    <a className="strip-tv" href="#/more">
      <span>
        <CastName line={whereLine(cast)} />
      </span>
    </a>
  );
}

/**
 * Where the station's picture was: the one place on the strip where a key of 40 px or more lies on no
 * words, and nothing has to move for it.
 */
function PlayKey({
  onPlay,
  label,
  focus,
}: {
  onPlay: () => void;
  label: string;
  focus: RefObject<boolean>;
}) {
  return (
    <Key
      ref={useHandOn<HTMLButtonElement>(focus)}
      className="strip-play"
      depth="flat"
      stack
      flush
      onClick={onPlay}
      aria-label={label}
    >
      <PlayIcon size={18} />
      Play
    </Key>
  );
}

function Filled({
  row,
  square,
  state,
  now,
  saverKey,
  catching,
  quality,
  play,
  tv,
}: {
  row: StationRow;
  /** The box with the logo and the cover, which is told whether the keyboard was on Play. */
  square: (focus: RefObject<boolean>) => ReactNode;
  state: StripState;
  now: number;
  saverKey: boolean;
  /** The sound stopped by itself, a moment ago, and is being got back. */
  catching: boolean;
  /** The house and a browser may play the same station in different formats (KALX: FLAC and AAC). */
  quality: string;
  /** Given while This phone, or its TV, is paused: what Play does. */
  play: (() => void) | null;
  /** The sound is on the TV this phone casts to. */
  tv: CastView | null;
}) {
  // It lives as long as the strip is open: folded, nobody's place is kept.
  const focus = useRef(false);
  const playing = state === 'playing';
  const song = isSong(row);
  // A stale feed shows its last good answer, whose song is long over: no bar for it.
  const p = playing && song && !row.stale && !play ? songProgress(row, now) : null;
  const bar = p && !p.hidden && row.duration ? { p, duration: row.duration } : null;
  const foot = catching ? CATCHING_UP : playing ? footLine(row, now) : '';
  const href = state === 'tuning' ? `#/last10/${row.slot}` : '#/last10';
  // A made-up number is no number: it shows once the server really counts (#98).
  const listeners = playing && !row.listenersAreSample ? row.listeners : null;
  const first = state === 'tuning' ? 'Tuning in' : row.title ? row.title : (row.note ?? 'On air');
  // The local station (#38) may be far off: its own city stands beside its name, and whose it is,
  // which is long for some states, takes the artist's line.
  const local = row.slot === LOCAL_SLOT;
  const where = local ? (row.artist ?? '') : row.city;
  const artist = local ? row.city : state === 'playing' && song ? (row.artist ?? '') : '';
  return (
    <>
      <div className="strip-main">
        {play ? (
          <PlayKey
            onPlay={play}
            label={`Play ${row.name} on ${tv ? 'your TV' : `this ${deviceWord()}`}`}
            focus={focus}
          />
        ) : (
          square(focus)
        )}
        <div className="strip-body">
          <div className="strip-id">
            <span className="strip-name">{row.name}</span>
            {tv ? <OnTv cast={tv} /> : <span className="strip-city">{where}</span>}
            {quality ? <span className="strip-plate">{quality}</span> : null}
          </div>
          <div className="strip-title" title={first}>
            {first}
          </div>
          <div className="strip-artist" title={artist || undefined}>
            {artist}
          </div>
          <div className="strip-meter">
            {bar ? (
              <>
                <span
                  className="strip-bar"
                  role="progressbar"
                  aria-label="Song progress"
                  aria-valuemin={0}
                  aria-valuemax={bar.duration}
                  aria-valuenow={Math.round(Math.min(bar.duration, Math.max(0, bar.p.elapsed)))}
                  aria-valuetext={bar.p.label}
                >
                  <i style={{ width: `${Math.round(bar.p.part * 100)}%` }} />
                </span>
                <span className="strip-time" aria-hidden="true">
                  {timeText(bar.p, bar.duration)}
                </span>
              </>
            ) : play ? (
              <span className="strip-late">Paused</span>
            ) : row.stale && playing ? (
              <span className="strip-late">Feed is late</span>
            ) : null}
            {listeners === null ? null : (
              <span className="strip-right">
                <span className="strip-listeners" role="img" aria-label={`${listeners} listening`}>
                  {listeners} in
                </span>
              </span>
            )}
          </div>
        </div>
      </div>
      {/* With the key at its end, the foot keeps its line when there is no show to say. */}
      {foot || saverKey ? (
        <div className="strip-foot">
          <span key={catching ? 'catching' : 'show'} className="strip-foot-line">
            {foot || '\u00a0'}
          </span>
        </div>
      ) : null}
      <a className="strip-open" href={href}>
        <span className="visually-hidden">{row.name}. Open its last 10 songs</span>
      </a>
    </>
  );
}
