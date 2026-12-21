import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  isSong,
  type StationRow,
  safeHref,
  songProgress,
  useOnAir,
  useServerClock,
} from '../../api';
import { Led, Panel, stationStyle, Well } from '../../theme';
import './strip.css';
import { announcement, markOf, type StripState, showLine, timeText, whereLabel } from './words';

export interface StripProps {
  /**
   * The slot for the dial sweep (#81). Whatever goes here is drawn over the strip's content while
   * it is tuning, out of the way of taps. The strip also says `data-state="tuning"` on itself and
   * keeps an empty `[data-slot="strip-sweep"]` layer, so the sweep can also draw into that.
   */
  sweep?: ReactNode;
}

function Logo({ row }: { row: StationRow }) {
  const href = safeHref(row.logo);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Well tone="white" className="strip-logo" aria-hidden="true">
      {href && failed !== href ? (
        <img src={href} alt="" onError={() => setFailed(href)} />
      ) : (
        markOf(row.name)
      )}
    </Well>
  );
}

/**
 * The now-playing strip: what is on, how far through the song, the stream's quality and the show
 * line at its foot. Folds to one line when nothing plays, and opens again when something does.
 */
export default function Strip({ sweep }: StripProps) {
  const { stations, playing, inHouse, mode } = useOnAir();
  // Progress is measured by the server's clock, never the phone's.
  const now = useServerClock(1000);

  const tuning = stations.find((s) => s.tuning) ?? null;
  const row = tuning ?? playing;
  const state: StripState = tuning ? 'tuning' : playing ? 'playing' : 'stopped';

  // What played last, to say so when it is folded away. Nothing on a fresh page.
  const lastName = useRef<string | null>(null);
  const last = row?.name ?? lastName.current;
  useEffect(() => {
    if (row) lastName.current = row.name;
  }, [row]);

  const says = announcement(state, row);

  return (
    <Panel
      tone="strip"
      as="section"
      className="strip"
      data-state={state}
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
        {state === 'tuning' ? sweep : null}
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
              <span className="strip-late">Feed is behind</span>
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
