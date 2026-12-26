// The Guide in the column of a wide window (#193, #364): the next three hours of every station, on
// the same kind of timeline as the full Guide and with its show blocks. It does not scroll sideways:
// the full Guide is a link away for that. Nothing here tunes, and nothing looks like a key: the
// station keys are beside it. A press on a show says more about it under its row.
import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { GuideStation, Show, StationRow } from '../../api';
import { hourLabel, LOCAL_SLOT, showName, sounds, useOnAir, useServerClock } from '../../api';
import { Panel, stationStyle } from '../../theme';
import { ems, shortName, songBox } from '../keys/what';
import './guide.css';
import './guide-list.css';
import { describeShow, endOf, isOn, moveCursor, shortClock, showCard } from './scale';
import { useAskForGuide } from './useAskForGuide';

const named = (show: Show) => (show.usual ? 'usually ' : '') + showName(show);

// The most that fits on one line of the name column, in ems ("The Current" does).
const ONE_LINE = 6;

/** How many hours the column shows, and how many where it is too narrow for that (a small phone). */
const HOURS = 3;
const HOURS_NARROW = 2;
/** The least room (px) the hours need for all three. */
const NARROW_PX = 210;
/** The timeline starts on a half hour, and at least this long before now, so the now line is in it. */
const LEAD_SECONDS = 600;
/** The end of a show that is cut by the edge is left out when it is narrower (px) than this: a finger
 * needs 40, and its block is 2 px narrower. */
const LEAST_CUT_PX = 42;
/** The narrowest block (px) with words in it: a wide capital, the three dots and its padding. */
const LEAST_WORDS_PX = 46;

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The half hour the column's timeline starts on. */
export function listFrom(now: number): number {
  const from = new Date((now - LEAD_SECONDS) * 1000);
  from.setMinutes(from.getMinutes() < 30 ? 0 : 30, 0, 0);
  return from.getTime() / 1000;
}

/** One block on a station's line. */
export interface Block {
  key: string;
  show: Show;
  /** Where it sits, as parts (0 to 1) of the hours shown. */
  left: number;
  width: number;
  /** It began before the hours shown, or goes on after them: that end is drawn open. */
  before: boolean;
  after: boolean;
  live: boolean;
  /** No show to draw: a dashed block with these words under its title. */
  bare?: string;
  /** What a press on it opens. Empty while there is nothing to say. */
  card: string[];
}

function cardOf(row: GuideStation, show: Show, now: number): string[] {
  const card = showCard(row, show, now);
  const next = row.shows.find((s) => s.start >= endOf(show));
  return [
    capital((show.usual ? 'usually ' : '') + (card.host ? show.title : showName(show))),
    [card.hours, card.left].filter(Boolean).join(' · '),
    card.host,
    card.more,
    // `more` says what follows where there is nothing else to say: not twice.
    next && !card.more.startsWith('Then ')
      ? `Then at ${shortClock(next.start)}: ${named(next)}`
      : '',
  ].filter(Boolean);
}

/** What one station has between `from` and `to`, drawn `room` px wide. Never empty. */
export function blocksOf(
  row: GuideStation,
  st: StationRow | undefined,
  now: number,
  from: number,
  to: number,
  room: number,
): Block[] {
  const blocks = row.shows.flatMap((show): Block[] => {
    const [start, end] = [Math.max(show.start, from), Math.min(endOf(show), to)];
    if (end <= start) return [];
    const [before, after] = [show.start < from, endOf(show) > to];
    const live = isOn(show, now);
    if (!live && (before || after) && ((end - start) / (to - from)) * room < LEAST_CUT_PX)
      return [];
    return [
      {
        key: `${row.name}:${show.start}`,
        show,
        left: (start - from) / (to - from),
        width: (end - start) / (to - from),
        before,
        after,
        live,
        card: cardOf(row, show, now),
      },
    ];
  });
  if (blocks.length) return blocks;

  // Nothing to put on the line: the song on air if there is one, and why there is no show.
  const box = st ? songBox(st) : null;
  const song = box?.kind === 'song' ? [box.main, box.sub].filter(Boolean).join(' · ') : '';
  const next = row.shows.find((s) => s.start >= now);
  const waiting = !next && row.state === 'waiting';
  let title = song || 'No programme guide';
  let sub = song ? 'song on now · no programme guide' : (st?.city ?? '');
  if (waiting) [title, sub] = ['Reading the schedule', song];
  else if (next) {
    title = song || 'Nothing listed now';
    sub = `then ${named(next)} at ${shortClock(next.start)}`;
  }
  return [
    {
      key: `${row.name}:bare`,
      show: { title, start: from, end: to },
      left: 0,
      width: 1,
      before: false,
      after: false,
      live: false,
      bare: sub,
      card: waiting ? [] : [title, capital(sub)].filter(Boolean),
    },
  ];
}

const percent = (part: number) => `${(100 * part).toFixed(3)}%`;

/** Two pixels are free at each end, but not at one that runs on past the edge. */
function placed({ left, width, before, after }: Block) {
  const [gap, end] = [before ? 0 : 2, after ? 0 : 2];
  return {
    left: `calc(${percent(left)} + ${gap}px)`,
    width: `calc(${percent(width)} - ${gap + end}px)`,
  };
}

export function GuideList() {
  const { guide, stations, actions } = useOnAir();
  const now = useServerClock(15_000);
  useAskForGuide(guide, actions.loadGuide);
  // By the station's name: a slot can be another station's after a change of the lineup (#257).
  const [open, setOpen] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const opened = useRef<HTMLLIElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hoursBox = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(330);
  const [said, setSaid] = useState('');
  const id = useId();

  useLayoutEffect(() => {
    const box = hoursBox.current;
    if (!box) return;
    const measure = () => box.clientWidth && setRoom(box.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const from = listFrom(now);
  const to = from + 3600 * (room < NARROW_PX ? HOURS_NARROW : HOURS);
  const part = (t: number) => (t - from) / (to - from);
  const halves: number[] = [];
  for (let t = from; t < to; t += 1800) halves.push(t);
  const onTheHour = (t: number) => new Date(t * 1000).getMinutes() === 0;

  // Before the first answer the lineup gives the rows, so the list is never empty and silent.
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
  const lines = rows.map((row) => {
    const st = stations.find((s) => s.name === row.name);
    const state = st && sounds(st) ? 'playing' : st?.tuning ? 'tuning' : undefined;
    return { row, st, state, blocks: blocksOf(row, st, now, from, to, room) };
  });

  // One Tab stop for all the shows, as in the full Guide. The arrows move between them.
  const all = lines.flatMap((line) => line.blocks);
  const playing = lines.find((line) => line.state === 'playing')?.blocks;
  const tabKey = (
    all.find((b) => b.key === cursor) ??
    playing?.find((b) => b.live) ??
    all.find((b) => b.live) ??
    all[0]
  )?.key;
  const onKeyDown = (event: KeyboardEvent, r: number, c: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(event.key)) return;
    event.preventDefault();
    const shows = lines.map((line) => line.blocks.map((b) => b.show));
    const spot = moveCursor(shows, r, c, event.key, from);
    const block = spot && lines[spot[0]]?.blocks[spot[1]];
    if (!block) return;
    setCursor(block.key);
    const drawn = list.current?.querySelector<HTMLElement>(`[data-key="${block.key}"]`);
    drawn?.focus({ preventScroll: true });
    drawn?.scrollIntoView?.({ block: 'nearest' });
  };

  useEffect(() => {
    if (open) opened.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);

  return (
    <Panel tone="strip" as="section" className="guide-list" aria-label="Guide">
      <div className="guide-list-head">
        <h2>Guide</h2>
        <a className="guide-list-full" href="#/guide">
          <span>Full guide</span>
        </a>
      </div>
      <div className="guide-list-ruler" aria-hidden="true">
        <span className="guide-list-clock">Now {shortClock(now)}</span>
        <div className="guide-list-hours" ref={hoursBox}>
          {halves.filter(onTheHour).map((t) => (
            <span key={t} className="guide-hour" style={{ left: percent(part(t)) }}>
              {hourLabel(t)}
            </span>
          ))}
          <i className="guide-now-dot" style={{ left: percent(part(now)) }} />
        </div>
      </div>
      <div className="guide-list-body">
        <div className="guide-list-scroll" ref={list}>
          <div className="guide-list-inner">
            <div className="guide-list-lines" aria-hidden="true">
              {halves.map((t) => (
                <i
                  key={t}
                  className="guide-list-line"
                  data-half={!onTheHour(t) || undefined}
                  style={{ left: percent(part(t)) }}
                />
              ))}
              <i className="guide-now" style={{ left: percent(part(now)) }} />
            </div>
            <ul>
              {lines.map(({ row, st, state, blocks }, r) => {
                const shown = blocks.find((b) => b.key === open && b.card.length > 0);
                const card = `${id}-${r}`;
                const name = shortName(row.name);
                return (
                  <li
                    key={row.name}
                    style={stationStyle(st?.look ?? null)}
                    ref={shown ? opened : undefined}
                  >
                    <div className="guide-list-row" data-state={state}>
                      <span
                        className="guide-list-station"
                        data-long={ems(name) > ONE_LINE || undefined}
                      >
                        <span>{name}</span>{' '}
                        {state ? <em>{state === 'playing' ? 'On air' : 'Tuning'}</em> : null}
                      </span>
                      <div className="guide-list-track">
                        {blocks.map((block, c) => {
                          const { key, show, bare } = block;
                          const isOpen = block === shown;
                          const sub = [
                            show.usual ? 'usually' : '',
                            show.always ? 'around the clock' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                            <button
                              key={key}
                              type="button"
                              className="guide-show"
                              data-key={key}
                              data-live={block.live || undefined}
                              data-usual={show.usual || undefined}
                              data-open={show.open || undefined}
                              data-bare={bare === undefined ? undefined : true}
                              data-before={block.before || undefined}
                              data-after={block.after || undefined}
                              aria-current={isOpen || undefined}
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? card : undefined}
                              aria-label={
                                bare === undefined
                                  ? describeShow(name, show, now).join(', ')
                                  : [`${name}: ${show.title}`, bare].filter(Boolean).join(', ')
                              }
                              tabIndex={key === tabKey ? 0 : -1}
                              style={placed(block)}
                              onKeyDown={(event) => onKeyDown(event, r, c)}
                              onClick={() => {
                                setCursor(key);
                                // While the schedule is read there is nothing to open yet.
                                if (!block.card.length) return;
                                setOpen(isOpen ? null : key);
                                // Said once, as it opens: not the minutes left, which would be
                                // read out again.
                                setSaid(isOpen ? '' : `${name}: ${block.card.join('. ')}`);
                              }}
                            >
                              {block.width * room < LEAST_WORDS_PX ? null : (
                                <span className="guide-label">
                                  <span className="guide-title">{show.title}</span>
                                  {bare || sub || show.host ? (
                                    <span className="guide-sub">
                                      {bare || sub}
                                      {sub && show.host ? ' · ' : ''}
                                      {show.host ? (
                                        <span className="guide-who">{show.host}</span>
                                      ) : null}
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {shown ? (
                      <div className="guide-list-card" id={card}>
                        {shown.card.map((line, n) => (
                          <p key={line} className={n ? undefined : 'guide-list-card-head'}>
                            {/* the host's line: "With" and then the person, in the pen. Only that
                                line: a station's own words can start "With" too */}
                            {shown.show.host && line === `With ${shown.show.host}` ? (
                              <>
                                With <span className="guide-with">{shown.show.host}</span>
                              </>
                            ) : (
                              line
                            )}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {said}
      </p>
    </Panel>
  );
}
