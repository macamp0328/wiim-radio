// Last 10 (issue #74, screen D): what a station has played, on a handwritten sheet, with Save and
// Share on every song. The shell draws the sheet and its close key; this draws what is on it.
// `slot` is the station's slot from #/last10/<slot>; without it, the playing station's.
import { useEffect, useRef, useState } from 'react';
import { type HistoryEntry, songKey, useOnAir } from '../../api';
import { Key } from '../../theme';
import './last10.css';
import { Row } from './Row';

export const HINT = 'Hold any station key to see its last 10.';

/** The sheet's ruled lines. They are all there from the start, written on or not. */
const LINES = 10;

/** A name for each line that stays the same when a newer song arrives above it. */
function keysFor(entries: HistoryEntry[]): string[] {
  const seen = new Map<string, number>();
  const keys: string[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const name = `${entries[i]?.title}|${entries[i]?.artist ?? ''}`;
    const nth = seen.get(name) ?? 0;
    seen.set(name, nth + 1);
    keys[i] = `${name}|${nth}`;
  }
  return keys;
}

/** The heading, which stays at the top of the sheet once the list has been scrolled. */
function Heading({ text }: { text: string }) {
  const head = useRef<HTMLHeadingElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    // The sheet's body is what scrolls. Only a scrolled heading needs to cover the lines: at
    // rest the hearts that fly off the first line's Save key pass over it.
    const body = head.current?.closest('.sheet-body');
    if (!body) return;
    const look = () => setStuck(body.scrollTop > 0);
    look();
    body.addEventListener('scroll', look, { passive: true });
    return () => body.removeEventListener('scroll', look);
  }, []);
  return (
    <h2 className="last10-head" ref={head} data-stuck={stuck || undefined}>
      {text}
    </h2>
  );
}

export default function Last10({ slot }: { slot?: string }) {
  const { ready, connection, stations, playing, history, updated, serverNow, actions } = useOnAir();
  const station = slot === undefined ? playing : stations.find((s) => String(s.slot) === slot);
  const number = station?.slot;

  // Ask when the sheet opens, and again with each new answer from the server, so that a song that
  // has just started joins the list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `updated` is when to ask again
  useEffect(() => {
    if (number !== undefined) void actions.loadHistory(number);
  }, [actions, number, updated]);

  const past = number === undefined ? undefined : history[number];
  const entries = past?.data?.entries.slice(0, LINES);
  const keys = keysFor(entries ?? []);
  const now = new Date(serverNow() * 1000);
  const onAir = station?.title && !station.stale ? songKey(station.title, station.artist) : null;

  let said = '';
  if (!station) {
    if (!ready) said = 'Looking...';
    else if (!stations.length && connection === 'down') said = 'Could not reach the radio.';
    else if (slot !== undefined) said = 'There is no station on that key.';
    else said = 'Nothing is playing right now.';
  } else if (!entries) {
    said = past?.error ? 'Could not load the last 10.' : 'Looking...';
  } else if (past?.error) {
    said = 'Could not refresh, so this list may be old.';
  } else if (!entries.length) {
    said = 'Nothing logged yet.';
  }

  // Why the station's key wears a badge (the Christmas tree, #34). The server's own words.
  const why = station?.badges?.map((badge) => badge.reason).join('. ');
  const retry = Boolean(station && past?.error);
  const ruled = !station || !entries?.length;
  const written = ruled ? 1 + Number(retry) : (entries?.length ?? LINES);

  // The sheet leaves room for its close key beside the first thing here, so this returns no box
  // of its own: the first thing is the heading.
  return (
    <>
      <Heading text={station ? `${station.name}: the last 10` : 'The last 10'} />
      {/* Always in the page, so a screen reader hears it change. Not role="status": the shell's
          one toast owns that role. */}
      <p className="last10-said" data-ruled={ruled || undefined} aria-live="polite">
        {said}
      </p>
      {station && past && retry ? (
        <div className="last10-try">
          <Key
            className="last10-retry"
            depth="low"
            aria-disabled={past.loading}
            onClick={() => {
              if (!past.loading) void actions.loadHistory(station.slot);
            }}
          >
            {past.loading ? 'Trying...' : 'Try again'}
          </Key>
        </div>
      ) : null}
      {station && entries?.length ? (
        <ol className="last10-list" aria-label={`${station.name}, newest first`}>
          {entries.map((entry, i) => (
            <Row
              key={`${station.slot}|${keys[i]}`}
              entry={entry}
              station={station.name}
              onNow={i === 0 && onAir !== null && songKey(entry.title, entry.artist) === onAir}
              now={now}
              place={i}
            />
          ))}
        </ol>
      ) : null}
      {Array.from({ length: LINES - written }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: blank lines, all alike
        <div key={i} className="last10-blank" aria-hidden="true" />
      ))}
      {/* The reason takes the hint's place, so the sheet is the same height with and without it. */}
      <p className="last10-hint" data-why={why ? 'true' : undefined}>
        {why || HINT}
      </p>
    </>
  );
}
