// The Guide in the column of a wide window (#193, #364): one block per station in its colour, with
// who is on now, when it ends and what is next. Nothing here tunes, and nothing looks like a key:
// the station keys are beside it. A press on a block says more about the show under it. The full
// timeline is a link away: it does not fit a column.
import { useEffect, useId, useRef, useState } from 'react';
import type { GuideStation, Show, StationRow } from '../../api';
import { showName, sounds, useOnAir, useServerClock } from '../../api';
import { Panel, stationStyle } from '../../theme';
import { ems, shortName, songBox } from '../keys/what';
import './guide-list.css';
import { endOf, isOn, shortClock, showCard } from './scale';
import { useAskForGuide } from './useAskForGuide';

const named = (show: Show) => (show.usual ? 'usually ' : '') + showName(show);

// The most that fits on one line of the name column, in ems ("The Current" does).
const ONE_LINE = 6;

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** What one block says, and what a press on it opens. */
export interface Block {
  title: string;
  /** The host named with the show, written after the title. */
  who?: string;
  sub: string;
  /** How much of the show has gone, 0 to 1. Null where no end is known. */
  gone: number | null;
  /** No schedule to draw from: the block is dashed. */
  bare: boolean;
  card: string[];
}

export function blockOf(row: GuideStation, st: StationRow | undefined, now: number): Block {
  const box = st ? songBox(st) : null;
  const song = box?.kind === 'song' ? [box.main, box.sub].filter(Boolean).join(' · ') : '';
  const on = row.shows.find((s) => isOn(s, now));
  const next = row.shows.find((s) => s.start >= (on ? endOf(on) : now));
  const then = next ? `then ${named(next)}` : '';

  if (!row.shows.length || (!on && !next)) {
    if (row.state === 'waiting') {
      return { title: 'Reading the schedule', sub: song, gone: null, bare: true, card: [] };
    }
    const title = song || 'No programme guide';
    const sub = song ? 'song on now · no programme guide' : (st?.city ?? '');
    return { title, sub, gone: null, bare: true, card: [title, sub].filter(Boolean) };
  }
  if (!on) {
    // A gap in the schedule: the song, if there is one, and what comes after.
    const title = song || 'Nothing listed now';
    const sub = next ? `${then} at ${shortClock(next.start)}` : '';
    return { title, sub, gone: null, bare: false, card: [title, capital(sub)] };
  }
  const ends = !on.always && !on.open;
  const until = on.always ? 'around the clock' : on.open ? '' : `until ${shortClock(endOf(on))}`;
  const card = showCard(row, on, now);
  return {
    title: capital((on.usual ? 'usually ' : '') + on.title),
    who: on.host ?? '',
    sub: [until, then].filter(Boolean).join(' · ') || (st?.city ?? ''),
    gone: ends ? (now - on.start) / (endOf(on) - on.start) : null,
    bare: false,
    card: [
      capital(named(on)),
      [card.hours, card.left].filter(Boolean).join(' · '),
      card.host,
      card.more,
      // `more` says what follows where there is nothing else to say: not twice.
      next && !card.more.startsWith('Then ')
        ? `Then at ${shortClock(next.start)}: ${named(next)}`
        : '',
    ].filter(Boolean),
  };
}

export function GuideList() {
  const { guide, stations, actions } = useOnAir();
  const now = useServerClock(15_000);
  useAskForGuide(guide, actions.loadGuide);
  // By name: a slot can be another station's after a change of the lineup (#257).
  const [open, setOpen] = useState<string | null>(null);
  const opened = useRef<HTMLLIElement>(null);
  const [said, setSaid] = useState('');
  const id = useId();
  // Before the first answer the lineup gives the rows, so the list is never empty and silent.
  const rows: GuideStation[] =
    guide.data?.stations ??
    stations.map((s) => ({
      slot: s.slot,
      name: s.name,
      state: guide.error ? 'failing' : 'waiting',
      scraped: false,
      shows: [],
    }));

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
      <div className="guide-list-body">
        <ul>
          {rows.map((row, i) => {
            const st = stations.find((s) => s.name === row.name);
            const block = blockOf(row, st, now);
            const state = st && sounds(st) ? 'playing' : st?.tuning ? 'tuning' : undefined;
            const isOpen = open === row.name && block.card.length > 0;
            const card = `${id}-${i}`;
            return (
              <li
                key={row.name}
                style={stationStyle(st?.look ?? null)}
                ref={isOpen ? opened : undefined}
              >
                <button
                  type="button"
                  className="guide-block"
                  data-state={state}
                  data-bare={block.bare || undefined}
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? card : undefined}
                  onClick={() => {
                    // While the schedule is read there is nothing to open yet.
                    if (!block.card.length) return;
                    setOpen(isOpen ? null : row.name);
                    // Said once, as it opens: not the minutes left, which would be read out again.
                    setSaid(isOpen ? '' : `${shortName(row.name)}: ${block.card.join('. ')}`);
                  }}
                >
                  <span
                    className="guide-block-station"
                    data-long={ems(shortName(row.name)) > ONE_LINE || undefined}
                  >
                    <span>{shortName(row.name)}</span>{' '}
                    {state ? <em>{state === 'playing' ? 'On air' : 'Tuning'}</em> : null}
                  </span>{' '}
                  <span className="guide-block-words">
                    <span className="guide-block-title">
                      {block.title}
                      {block.who ? (
                        <>
                          {' with '}
                          <span className="guide-block-who">{block.who}</span>
                        </>
                      ) : null}
                    </span>{' '}
                    <span className="guide-block-sub">{block.sub}</span>
                  </span>
                  {block.gone === null ? null : (
                    <i
                      className="guide-block-bar"
                      aria-hidden="true"
                      style={{ width: `${Math.round(100 * block.gone)}%` }}
                    />
                  )}
                </button>
                {isOpen ? (
                  <div className="guide-block-card" id={card}>
                    {block.card.map((line) => (
                      <p key={line}>
                        {/* the host's line: "With" and then the person, in the pen. Only that line: a
                            station's own words can start "With" too */}
                        {block.who && line === `With ${block.who}` ? (
                          <>
                            With <span className="guide-block-with">{block.who}</span>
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
      <p className="visually-hidden" aria-live="polite">
        {said}
      </p>
    </Panel>
  );
}
