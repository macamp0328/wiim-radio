// The Guide (#75): what is on across every station, on a grid that scrolls both ways, with the
// station names pinned at the side and the hours at the top. It only shows: nothing here tunes.
//
// It lays out from the room it is given (a phone screen, or the wide layout's side panel), never
// from the window. Its parent decides the height.
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { GuideAnswer, GuideStation, Resource, Show } from '../../api';
import { dayLabel, hourLabel, useOnAir, useServerClock } from '../../api';
import { stationStyle } from '../../theme';
import './guide.css';
import { shortName } from '../keys/what';
import {
  cornerDay,
  type dayWord,
  describeShow,
  GUIDE_REFRESH_MS,
  GUIDE_RETRY_MS,
  GUIDE_WAIT_MS,
  guideSpan,
  isOn,
  moveCursor,
  NAMES_PX,
  nowAndNext,
  openAt,
  PX_PER_HOUR,
  placeShow,
  shortClock,
  xOf,
} from './scale';

/** The narrowest a show's words are drawn: a wide capital and the three dots. */
const LEAST_WORDS_PX = 30;

const keyOf = (row: GuideStation, show: Show) => `${row.slot}:${show.start}`;

/** Ask for the guide when it opens, again soon while it is being read, and now and then after. */
function useAskForGuide(guide: Resource<GuideAnswer>, load: () => Promise<void>): void {
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (guide.loading) return;
    const wait = guide.error
      ? GUIDE_RETRY_MS
      : guide.data && !guide.data.ready
        ? GUIDE_WAIT_MS
        : GUIDE_REFRESH_MS;
    const timer = setTimeout(() => void load(), wait);
    return () => clearTimeout(timer);
  }, [guide, load]);
}

/** A station's name, allowed to wrap before a number: "Eclectic / 24", not "Eclectic2 / 4". */
function breakable(name: string): ReactNode[] {
  // No lookbehind: iOS before 16.4 cannot read one, and would not load the page at all.
  return name
    .replace(/([A-Za-z])(?=\d)/g, '$1\n')
    .split('\n')
    .flatMap((part, i) => (i ? [<wbr key={part} />, part] : [part]));
}

/** The time zone the times are shown in, in words ("America/New York"), or empty. */
function zoneName(): string {
  try {
    return (Intl.DateTimeFormat().resolvedOptions().timeZone || '').replaceAll('_', ' ');
  } catch {
    return '';
  }
}

export default function Guide() {
  const { guide, stations, playingSlot, inHouse, actions } = useOnAir();
  const now = useServerClock(15_000);
  useAskForGuide(guide, actions.loadGuide);
  const [from, to] = guideSpan(now);
  const hintId = useId();

  // Before the first answer the lineup gives the rows, so the grid is never empty and silent.
  const rows: GuideStation[] =
    guide.data?.stations ??
    stations.map((s) => ({
      slot: s.slot,
      name: s.name,
      state: guide.error ? 'failing' : 'waiting',
      scraped: false,
      shows: [],
    }));
  const drawn = rows.map((row) => row.shows.filter((show) => placeShow(show, from, to)));
  const looks = new Map(stations.map((s) => [s.slot, s.look]));

  // ---- the show that was tapped, and the one Tab lands on ----

  const [picked, setPicked] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  let pick: { row: GuideStation; show: Show } | null = null;
  const keys: string[] = [];
  let onNow: string | null = null;
  let onNowPlaying: string | null = null;
  for (const [r, row] of rows.entries()) {
    for (const show of drawn[r] ?? []) {
      const key = keyOf(row, show);
      keys.push(key);
      if (key === picked) pick = { row, show };
      if (isOn(show, now)) {
        onNow ??= key;
        if (row.slot === playingSlot) onNowPlaying = key;
      }
    }
  }
  const tabKey = cursor && keys.includes(cursor) ? cursor : (onNowPlaying ?? onNow ?? keys[0]);

  // ---- scrolling ----

  const grid = useRef<HTMLDivElement>(null);
  const [edgeDay, setEdgeDay] = useState<ReturnType<typeof dayWord>>('');
  const lastFrom = useRef<number | null>(null);

  /** The time at the left edge of the view, just right of the names. */
  const edgeTime = useCallback(
    () => from + ((grid.current?.scrollLeft ?? 0) / PX_PER_HOUR) * 3600,
    [from],
  );

  // Open at now. When the hour turns the left edge moves on an hour, so the place moves with it.
  useLayoutEffect(() => {
    const box = grid.current;
    if (!box) return;
    if (lastFrom.current === null) box.scrollLeft = openAt(now, from);
    else if (from !== lastFrom.current) {
      box.scrollLeft = Math.max(0, box.scrollLeft - xOf(from, lastFrom.current));
    }
    lastFrom.current = from;
  }, [from, now]);

  // A show's name stays in view while its block scrolls (position: sticky). This gives the name
  // only the room left in its block, so the end of a show does not push it under the names, and
  // says in the corner which day the left edge is in.
  const fit = useCallback(() => {
    const box = grid.current;
    if (!box) return;
    const x = box.scrollLeft;
    for (const label of box.querySelectorAll<HTMLElement>('[data-left]')) {
      const left = Number(label.dataset.left);
      const width = Number(label.dataset.width);
      const room = Math.max(0, Math.min(width - 16, left + width - x - 16));
      if (label.style.maxWidth !== `${room}px`) label.style.maxWidth = `${room}px`;
      // With no room for a letter and the three dots, no words: not half a letter.
      const seen = room < LEAST_WORDS_PX ? 'hidden' : '';
      if (label.style.visibility !== seen) label.style.visibility = seen;
    }
    setEdgeDay(cornerDay(edgeTime(), now, box.clientWidth - NAMES_PX));
  }, [edgeTime, now]);
  useLayoutEffect(fit);

  // ---- the keyboard: one Tab stop, arrows move between shows ----

  function onKeyDown(event: KeyboardEvent, r: number, c: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(event.key)) return;
    event.preventDefault(); // the arrows move between shows, not the grid under them
    const spot = moveCursor(drawn, r, c, event.key, edgeTime());
    if (!spot) return;
    const [row, show] = [rows[spot[0]], drawn[spot[0]]?.[spot[1]]];
    if (!row || !show) return;
    const key = keyOf(row, show);
    setCursor(key);
    const block = grid.current?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    block?.focus({ preventScroll: true });
    block?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  // ---- the plate under the grid ----

  const zone = zoneName();
  const times = `Times are your phone's own${zone ? ` (${zone})` : ''}. A dashed show is a guess.`;
  let head = 'Tap a show for more';
  let text = times;
  if (pick) {
    [head, text] = describeShow(pick.row.name, pick.show, now);
  } else if (!guide.data && guide.error) {
    head = 'Could not load the guide';
    text = inHouse ? 'Is the dashboard still running on the Mac?' : 'Trying again in a moment.';
  } else if (!guide.data?.ready) {
    head = 'Reading the schedules';
  } else if (guide.error) {
    text = 'Could not refresh just now, so this may be out of date.';
  } else if (!keys.length) {
    head = 'No schedules to show';
  }

  // ---- drawing ----

  const hours: number[] = [];
  for (let t = from; t < to; t += 3600) hours.push(t);
  const nowLeft = NAMES_PX + xOf(now, from);

  return (
    <div className="guide">
      <ul className="visually-hidden" aria-label="On now and next">
        {rows.map((row) => {
          const said = nowAndNext(row, now);
          return said ? <li key={row.slot}>{`${row.name}: ${said}`}</li> : null;
        })}
      </ul>
      <p className="visually-hidden" id={hintId}>
        Arrow keys move between shows. Enter says what a show is and when.
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a scrolling grid, not a set of form fields */}
      <div
        className="guide-grid"
        ref={grid}
        onScroll={fit}
        role="group"
        aria-label="Programme grid"
        aria-describedby={hintId}
      >
        <div className="guide-inner" style={{ width: NAMES_PX + xOf(to, from) }}>
          {hours.map((t) => (
            <i
              key={t}
              className="guide-rule"
              style={{ left: NAMES_PX + xOf(t, from) }}
              aria-hidden="true"
            />
          ))}
          <div className="guide-ruler" aria-hidden="true">
            {hours.map((t) => (
              <span key={t} className="guide-hour" style={{ left: NAMES_PX + xOf(t, from) + 6 }}>
                {new Date(t * 1000).getHours() === 0 ? dayLabel(t) : hourLabel(t)}
              </span>
            ))}
            <i className="guide-now-dot" style={{ left: nowLeft }} />
            <span className="guide-corner">{edgeDay || `Now ${shortClock(now)}`}</span>
          </div>
          {rows.map((row, r) => {
            const playing = row.slot === playingSlot;
            return (
              <div
                key={row.slot}
                className="guide-row"
                data-slot-row={row.slot}
                style={stationStyle(looks.get(row.slot))}
              >
                <span className="guide-name" data-playing={playing || undefined}>
                  <i className="guide-lamp" aria-hidden="true" />
                  {/* Drawn without its frequency, as on its key; read out whole. */}
                  <span aria-hidden="true">{breakable(shortName(row.name))}</span>
                  <span className="visually-hidden">
                    {row.name}
                    {playing ? ', playing' : ''}
                  </span>
                </span>
                {!drawn[r]?.length && row.state === 'waiting' ? (
                  <span className="guide-empty">Reading the schedule</span>
                ) : null}
                {drawn[r]?.map((show, c) => {
                  const place = placeShow(show, from, to);
                  if (!place) return null;
                  const key = keyOf(row, show);
                  const [what, when] = describeShow(row.name, show, now);
                  const sub = show.always
                    ? 'around the clock'
                    : [show.usual ? 'usually' : '', show.host].filter(Boolean).join(' · ');
                  return (
                    <button
                      key={key}
                      type="button"
                      className="guide-show"
                      data-key={key}
                      data-live={isOn(show, now) || undefined}
                      data-usual={show.usual || undefined}
                      data-open={show.open || undefined}
                      aria-current={key === picked || undefined}
                      aria-label={`${what}, ${when}`}
                      tabIndex={key === tabKey ? 0 : -1}
                      style={{
                        left: NAMES_PX + place.left + 3,
                        // Five pixels free before the next one; a show of a few minutes needs its own.
                        width: Math.max(4, Math.min(8, place.width - 1), place.width - 5),
                      }}
                      onClick={() => {
                        setPicked(key);
                        setCursor(key);
                      }}
                      onKeyDown={(event) => onKeyDown(event, r, c)}
                    >
                      <span className="guide-label" data-left={place.left} data-width={place.width}>
                        <span className="guide-title">{show.title}</span>
                        {sub ? <span className="guide-sub">{sub}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          <i className="guide-now" style={{ left: nowLeft }} aria-hidden="true" />
        </div>
      </div>
      {/* Not role="status": the shell's one toast owns that. */}
      <div className="guide-plate" aria-live="polite" aria-atomic="true">
        <span className="guide-plate-head">{head}</span>
        <span className="guide-plate-text">{text}</span>
      </div>
    </div>
  );
}
