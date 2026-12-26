// The Guide (#75): what is on across every station, on a grid that scrolls both ways, with the
// station names pinned at the side and the hours at the top. A station's name is a key that tunes
// to it, and the box at the foot says more about the show that was tapped, with a Play key (#191).
// Nothing else here tunes: a tap on a show only shows.
//
// It lays out from the room it is given (a phone screen, or the wide layout's side panel), never
// from the window. Its parent decides the height.
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { GuideStation, Show, StationRow } from '../../api';
import {
  dayLabel,
  deviceWord,
  hourLabel,
  LOCAL_SLOT,
  sounds,
  useOnAir,
  useServerClock,
} from '../../api';
import { Key, PlayIcon, stationStyle } from '../../theme';
import './guide.css';
import { shortName } from '../keys/what';
import {
  cornerDay,
  type dayWord,
  describeShow,
  guideSpan,
  isOn,
  moveCursor,
  NAMES_PX,
  nowAndNext,
  openAt,
  PX_PER_HOUR,
  placeShow,
  shortClock,
  showCard,
  xOf,
} from './scale';
import { useAskForGuide } from './useAskForGuide';

/** The narrowest a show's words are drawn: a wide capital and the three dots. */
const LEAST_WORDS_PX = 30;

/** How far a finger or the mouse may move (px) on a station's name before it is a drag, not a tap. */
const TAP_SLOP = 10;

/** By the station's name: its key can be another station's after a change of the lineup (#257). */
const keyOf = (row: GuideStation, show: Show) => `${row.name}:${show.start}`;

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

export default function Guide({
  tapped,
}: {
  /** For the bench: open with the show on now of this station already tapped. */
  tapped?: number;
} = {}) {
  const { guide, stations, playingSlot, inHouse, mode, switching, actions } = useOnAir();
  const now = useServerClock(15_000);
  useAskForGuide(guide, actions.loadGuide);
  const [from, to] = guideSpan(now);
  const hintId = useId();

  // Before the first answer the lineup gives the rows, so the grid is never empty and silent.
  const rows: GuideStation[] =
    guide.data?.stations ??
    // (The local station has no schedule, so no row, #38.)
    stations
      .filter((s) => s.slot !== LOCAL_SLOT)
      .map((s) => ({
        slot: s.slot,
        name: s.name,
        state: guide.error ? 'failing' : 'waiting',
        scraped: false,
        shows: [],
      }));
  const drawn = rows.map((row) => row.shows.filter((show) => placeShow(show, from, to)));
  /** The station of a row. None while the guide and the page have different lineups (#257). */
  const stationOf = (row: GuideStation): StationRow | undefined =>
    stations.find((s) => s.slot === row.slot && s.name === row.name);

  // ---- tuning: the same rules and words as the station keys on the deck ----

  const tuneTo = (st: StationRow) => {
    // One switch at a time: the server answers 409 busy, and the page says so without asking.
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
  /** Washed out as the deck's keys are: cannot play now, and not merely waiting out a switch. */
  const faded = (st: StationRow) => !st.canPlay && !(mode === 'house' && switching);

  // ---- the show that was tapped, and the one Tab lands on ----

  const [picked, setPicked] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nameCursor, setNameCursor] = useState<number | null>(null);
  let pick: { row: GuideStation; show: Show } | null = null;
  const keys: string[] = [];
  let onNow: string | null = null;
  let onNowPlaying: string | null = null;
  for (const [r, row] of rows.entries()) {
    for (const show of drawn[r] ?? []) {
      const key = keyOf(row, show);
      keys.push(key);
      const asked = picked === null && row.slot === tapped && isOn(show, now);
      if (key === picked || asked) pick = { row, show };
      if (isOn(show, now)) {
        onNow ??= key;
        if (row.slot === playingSlot) onNowPlaying = key;
      }
    }
  }
  const tabKey = cursor && keys.includes(cursor) ? cursor : (onNowPlaying ?? onNow ?? keys[0]);
  const slots = rows.map((row) => row.slot);
  const tabName =
    [nameCursor, playingSlot].find((slot) => slot !== null && slots.includes(slot)) ?? slots[0];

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

  // ---- a tap on a station's name, told from a drag of the grid that began on it ----

  const press = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const onNameDown = (event: PointerEvent) => {
    const box = grid.current;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      left: box?.scrollLeft ?? 0,
      top: box?.scrollTop ?? 0,
    };
  };
  const onNameClick = (event: MouseEvent, st: StationRow) => {
    const from = press.current;
    press.current = null;
    // A click from the keyboard or a screen reader (`detail` 0) has no drag to tell it from.
    if (from && event.detail > 0) {
      const box = grid.current;
      const moved = Math.hypot(event.clientX - from.x, event.clientY - from.y);
      const scrolled = Math.hypot(
        (box?.scrollLeft ?? 0) - from.left,
        (box?.scrollTop ?? 0) - from.top,
      );
      if (moved > TAP_SLOP || scrolled > TAP_SLOP) return;
    }
    tuneTo(st);
  };

  /** Move focus, and the Tab stop with it, to a station's name key. */
  function focusName(slot: number) {
    setNameCursor(slot);
    const key = grid.current?.querySelector<HTMLElement>(`[data-slot-row="${slot}"] .guide-tune`);
    key?.focus({ preventScroll: true });
    key?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function focusShow(r: number, c: number) {
    const [row, show] = [rows[r], drawn[r]?.[c]];
    if (!row || !show) return;
    const key = keyOf(row, show);
    setCursor(key);
    const block = grid.current?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    block?.focus({ preventScroll: true });
    block?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function onNameKey(event: KeyboardEvent, r: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const to = { ArrowUp: r - 1, ArrowDown: r + 1, Home: 0, End: rows.length - 1 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      const row = rows[to];
      if (row) focusName(row.slot);
    } else if (event.key === 'ArrowRight') {
      // Into the station's own row, at what is on there.
      event.preventDefault();
      const shows = drawn[r] ?? [];
      const on = shows.findIndex((show) => isOn(show, now));
      focusShow(r, Math.max(0, on));
    }
  }

  // ---- the keyboard: one Tab stop for the shows and one for the names, arrows move between ----

  function onKeyDown(event: KeyboardEvent, r: number, c: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(event.key)) return;
    event.preventDefault(); // the arrows move between shows, not the grid under them
    const spot = moveCursor(drawn, r, c, event.key, edgeTime());
    const slot = rows[r]?.slot;
    // Left of the first show is its station's name.
    if (spot) focusShow(spot[0], spot[1]);
    else if (event.key === 'ArrowLeft' && slot !== undefined) focusName(slot);
  }

  // ---- the box under the grid ----

  const zone = zoneName();
  const times = `Times are your ${deviceWord()}'s own${zone ? ` (${zone})` : ''}. A dashed show is a guess.`;
  const card = pick ? showCard(pick.row, pick.show, now) : null;
  const picking = pick ? stationOf(pick.row) : undefined;
  let head = card?.head ?? 'Tap a show for more';
  let text = times;
  if (card) {
    text = card.more;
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
  const playing = Boolean((picking && sounds(picking)) || picking?.tuning);
  const playWord = picking?.tuning ? 'Tuning' : picking && sounds(picking) ? 'Playing' : 'Play';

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
        Arrow keys move between shows. Enter says what a show is and when. A station's name plays
        it.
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
            const station = stationOf(row);
            const on = Boolean(station?.playing || station?.tuning);
            return (
              <div
                key={row.slot}
                className="guide-row"
                data-slot-row={row.slot}
                style={stationStyle(station?.look)}
              >
                <span className="guide-name">
                  <Key
                    station={station?.look ?? null}
                    depth="flat"
                    className="guide-tune"
                    latched={on}
                    data-playing={(station && sounds(station)) || undefined}
                    data-tuning={station?.tuning || undefined}
                    aria-disabled={!station || faded(station) || undefined}
                    aria-label={`Play ${row.name}`}
                    tabIndex={row.slot === tabName ? 0 : -1}
                    onPointerDown={onNameDown}
                    onClick={(event) => station && onNameClick(event, station)}
                    onFocus={() => setNameCursor(row.slot)}
                    onKeyDown={(event) => onNameKey(event, r)}
                  >
                    <i className="guide-lamp" aria-hidden="true" />
                    {/* Drawn without its frequency, as on its station key. */}
                    <span aria-hidden="true">{breakable(shortName(row.name))}</span>
                  </Key>
                </span>
                {!drawn[r]?.length && row.state === 'waiting' ? (
                  <span className="guide-empty">Reading the schedule</span>
                ) : null}
                {drawn[r]?.map((show, c) => {
                  const place = placeShow(show, from, to);
                  if (!place) return null;
                  const key = keyOf(row, show);
                  const [what, when] = describeShow(row.name, show, now);
                  const usual = show.usual ? 'usually' : '';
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
                        {show.always ? (
                          <span className="guide-sub">around the clock</span>
                        ) : usual || show.host ? (
                          <span className="guide-sub">
                            {usual}
                            {usual && show.host ? ' · ' : ''}
                            {show.host ? <span className="guide-who">{show.host}</span> : null}
                          </span>
                        ) : null}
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
      <div className="guide-plate">
        <span className="guide-plate-head">{head}</span>
        {card && picking ? (
          <div className="guide-plate-row">
            <div className="guide-plate-meta">
              <span>
                {/* The dot stays with the hours, so a second line never starts with one. */}
                <span className="guide-plate-fact">
                  {card.hours}
                  {card.left ? ' ·' : ''}
                </span>{' '}
                {card.left ? <span className="guide-plate-fact">{card.left}</span> : null}
              </span>
              {card.host ? <span className="guide-with">{card.host}</span> : null}
            </div>
            <Key
              station={picking.look}
              depth="low"
              className="guide-play"
              latched={playing}
              aria-disabled={faded(picking) || undefined}
              aria-label={`${playWord} ${picking.name}`}
              onClick={() => tuneTo(picking)}
            >
              <PlayIcon size={16} />
              {playWord}
            </Key>
          </div>
        ) : null}
        {/* Keyed, so that another show starts at its first line, not where this one was read to. */}
        {text ? (
          <p className="guide-plate-text" key={pick ? keyOf(pick.row, pick.show) : 'rest'}>
            {text}
          </p>
        ) : null}
      </div>
      {/*
        What a screen reader is told when the box changes. Apart from the box, so that the time left
        does not read it all out again every minute. Not role="status": the shell's toast owns that.
      */}
      <p className="visually-hidden guide-said" aria-live="polite" aria-atomic="true">
        {[head, card?.hours, card?.host, text].filter(Boolean).join('. ')}
      </p>
    </div>
  );
}
