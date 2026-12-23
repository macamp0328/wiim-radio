// The Guide as a thin list, for the column of a wide window (#193): each station, who is on now and
// what is next. Nothing here tunes. The full timeline is a link away: it does not fit a column.
import type { GuideStation, Show } from '../../api';
import { showName, useOnAir, useServerClock } from '../../api';
import { Panel } from '../../theme';
import { shortName } from '../keys/what';
import './guide-list.css';
import { endOf, isOn } from './scale';
import { useAskForGuide } from './useAskForGuide';

const named = (show: Show) => (show.usual ? 'usually ' : '') + showName(show);

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * The lines under a station's name: who is on now ("Laurie Gallardo"), and what is next ("then Jay
 * Trachtenberg") on a line of its own, so that a long show cannot cut it off.
 */
export function nowThenNext(row: GuideStation, now: number): string[] {
  if (!row.shows.length) return [row.state === 'waiting' ? 'Reading the schedule' : 'No schedule'];
  const on = row.shows.find((s) => isOn(s, now));
  const next = row.shows.find((s) => s.start >= (on ? endOf(on) : now));
  const lines = [on ? capital(named(on)) : '', next ? `then ${named(next)}` : ''].filter(Boolean);
  if (!lines.length) return ['No schedule'];
  return on ? lines : lines.map(capital);
}

export function GuideList() {
  const { guide, stations, actions } = useOnAir();
  const now = useServerClock(15_000);
  useAskForGuide(guide, actions.loadGuide);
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
          {rows.map((row) => (
            <li key={row.slot}>
              <span className="guide-list-name">{shortName(row.name)}</span>
              <span className="guide-list-shows">
                {nowThenNext(row, now).map((line, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: now, then next: the place is the key
                  <span key={i} className="guide-list-line">
                    {line}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
