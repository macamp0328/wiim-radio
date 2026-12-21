import { type ReactNode, useEffect, useRef, useState } from 'react';
import { isSong, type StationRow, safeHref, songProgress, useServerClock } from '../../api';
import { Led, Panel, stationStyle, Well } from '../../theme';
import { TuningSweep, useTunedOnAir } from '../tuning';
import './strip.css';
import { announcement, markOf, type StripState, showLine, timeText, whereLabel } from './words';

export interface StripProps {
  /**
   * What is drawn over the strip's content while it tunes, and while it locks on, out of the way
   * of taps. Left out, the dial sweep of #81 (`TuningSweep`). The strip also says
   * `data-state="tuning"` on itself.
   */
  sweep?: ReactNode;
}

function Logo({ row }: { row: StationRow }) {
  const href = safeHref(row.logo);
  // The drawn mark stays until the picture has really loaded, so a slow logo is never a blank box.
  const [state, setState] = useState<{ href: string; ok: boolean } | null>(null);
  const loaded = state?.href === href && state.ok;
  const failed = state?.href === href && !state.ok;
  return (
    <Well tone="white" className="strip-logo" aria-hidden="true">
      {loaded ? null : markOf(row.name)}
      {href && !failed ? (
        <img
          src={href}
          alt=""
          data-loaded={loaded ? 'true' : undefined}
          onLoad={() => setState({ href, ok: true })}
          onError={() => setState({ href, ok: false })}
        />
      ) : null}
    </Well>
  );
}

/**
 * The now-playing strip: what is on, how far through the song, the stream's quality and the show
 * line at its foot. Folds to one line when nothing plays, and opens again when something does.
 */
export default function Strip({ sweep }: StripProps) {
  const { onAir, tuning: motion } = useTunedOnAir();
  const { stations, playing, inHouse, mode } = onAir;
  const tuning = stations.find((s) => s.tuning) ?? null;
  const row = tuning ?? playing;
  const state: StripState = tuning ? 'tuning' : playing ? 'playing' : 'stopped';

  // Progress is measured by the server's clock, never the phone's.
  // It only needs to tick while a song plays: a folded strip has no bar to move.
  const ticking = Boolean(playing || tuning);
  const now = useServerClock(ticking ? 1000 : 60_000);

  // What played last, to say so when it is folded away. Nothing on a fresh page.
  const lastName = useRef<string | null>(null);
  // Only a station that really played counts: a switch that is cancelled while tuning is not it.
  const last = playing?.name ?? lastName.current;
  useEffect(() => {
    if (playing) lastName.current = playing.name;
  }, [playing]);

  const says = announcement(state, row);

  return (
    <Panel
      tone="strip"
      as="section"
      className="strip"
      data-state={state}
      data-tune={motion.motion && motion.phase !== 'idle' ? motion.phase : undefined}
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
      {row && state !== 'stopped' ? (
        <Filled row={row} state={state} now={now} house={inHouse ? mode === 'house' : null} />
      ) : (
        <div className="strip-idle">
          <Led tone="off" size={13} />
          <span>Nothing playing</span>
          {last ? <span>Last: {last}</span> : null}
        </div>
      )}
      <div className="strip-sweep" data-slot="strip-sweep">
        {state === 'tuning' || motion.phase === 'locking' ? (sweep ?? <TuningSweep />) : null}
      </div>
    </Panel>
  );
}

function Filled({
  row,
  state,
  now,
  house,
}: {
  row: StationRow;
  state: StripState;
  now: number;
  /** True for the house, false for this phone, null when the page has no house to choose. */
  house: boolean | null;
}) {
  const playing = state === 'playing';
  const song = isSong(row);
  // A stale feed shows its last good answer, whose song is long over: no bar for it.
  const p = playing && song && !row.stale ? songProgress(row, now) : null;
  const bar = p && !p.hidden && row.duration ? { p, duration: row.duration } : null;
  const foot = playing ? showLine(row) : '';
  const href = state === 'tuning' ? `#/last10/${row.slot}` : '#/last10';

  return (
    <>
      <div className="strip-main">
        <Logo row={row} />
        <div className="strip-body">
          <div className="strip-id">
            <span className="strip-name">{row.name}</span>
            <span className="strip-city">{row.city}</span>
            {row.quality ? <span className="strip-plate">{row.quality}</span> : null}
          </div>
          <div className="strip-song">
            {state === 'tuning' ? (
              'Tuning in'
            ) : row.title ? (
              <>
                <span className="strip-title">{row.title}</span>
                {song && row.artist ? <>&nbsp; {row.artist}</> : null}
              </>
            ) : (
              (row.note ?? 'On air')
            )}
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
            ) : row.stale && playing ? (
              <span className="strip-late">Feed is late</span>
            ) : null}
            {playing ? (
              <span className="strip-right">
                {house === null ? null : (
                  <span className="strip-where">{whereLabel(house ? 'house' : 'phone')}</span>
                )}
                <span
                  className="strip-listeners"
                  role="img"
                  aria-label={`${row.listeners} listening`}
                >
                  {row.listeners} in
                </span>
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {foot ? <div className="strip-foot">{foot}</div> : null}
      <a className="strip-open" href={href}>
        <span className="visually-hidden">{row.name}. Open its last 10 songs</span>
      </a>
    </>
  );
}
