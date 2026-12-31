// Last 10 (issue #74, screen D): what a station has played, on a handwritten sheet, with Save and
// Share on every song. The shell draws the sheet and its close key; this draws what is on it.
// `slot` is the station's slot from #/last10/<slot>; without it, the playing station's.
// A station with a story (#321) has its line to choose by above the songs, and the paper turns over.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type HistoryEntry, LOCAL_SLOT, songKey, useOnAir } from '../../api';
import { chooseLine } from '../../stories';
import { Key } from '../../theme';
import { About, ChooseLine, useStory } from './About';
import './last10.css';
import { lineOnNow } from './lines';
import { Row } from './Row';
import { slips } from './slip';
import { turnOver } from './turn';
import { useSlideDown } from './useSlideDown';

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

/** Which side of the paper was last turned to. Undefined: it has not been turned. */
type Side = 'story' | 'songs';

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
    <h2 className="last10-head" ref={head} tabIndex={-1} data-stuck={stuck || undefined}>
      {text}
    </h2>
  );
}

export default function Last10({ slot, about = false }: { slot?: string; about?: boolean }) {
  const { ready, connection, stations, playing, history, updated, serverNow, actions } = useOnAir();
  const asked = slot === undefined ? playing : stations.find((s) => String(s.slot) === slot);
  // The paper's side, and the station whose story it is: it stays that one's while it is read, even
  // if something else starts playing. `about` (the bench) starts turned over.
  const [turn, setTurn] = useState<{ slot?: string; side?: Side; station?: string }>({
    slot,
    side: about ? 'story' : undefined,
  });
  // Another station's paper starts on its songs.
  if (turn.slot !== slot) setTurn({ slot });
  const read = turn.slot === slot && turn.side === 'story';
  const name = (read ? turn.station : undefined) ?? asked?.name;
  const station = read && turn.station ? stations.find((s) => s.name === turn.station) : asked;
  const number = station?.slot;
  const line = name ? chooseLine(name) : null;
  const { story, failed } = useStory(line === null ? null : (name as string));
  const turned = read && line !== null;

  // Turned over, the paper is read from its top; the focus goes with what was touched.
  const paper = useRef<HTMLDivElement>(null);
  const was = useRef(turned);
  /** What the paper lies in, noted when it is turned: the side turned to may have nothing of ours. */
  const lying = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (was.current === turned) return;
    was.current = turned;
    const body = lying.current;
    if (body) body.scrollTop = 0;
    // Another station, with no story, may be playing by now: then there is only the heading.
    const to = turned ? null : body?.querySelector<HTMLElement>('.last10-choose');
    (to ?? body?.querySelector<HTMLElement>('.last10-head'))?.focus({ preventScroll: true });
  }, [turned]);

  // Ask when the sheet opens, and again with each new answer from the server, so that a song that
  // has just started joins the list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `updated` is when to ask again
  useEffect(() => {
    // (A finger on a station key has asked already: that answer is on its way.)
    if (number !== undefined && !history[number]?.loading) void actions.loadHistory(number);
  }, [actions, number, updated]);

  const past = number === undefined ? undefined : history[number];
  const entries = past?.data?.entries.slice(0, LINES);
  const keys = keysFor(entries ?? []);
  // Songs that are here before the paper is unrolled are written on it. Later ones arrive.
  const first = useRef(true);
  const written = useRef<{ of?: number; is: boolean | null }>({ is: null });
  // With no station in its address the paper is the playing one's: another one's songs arrive on it.
  if (written.current.of !== number) {
    const other = written.current.of !== undefined && written.current.is !== null;
    written.current = { of: number, is: other ? false : null };
  }
  if (entries && written.current.is === null)
    written.current.is = first.current || [...slips].some((slip) => slip.rolled);
  first.current = false;
  const list = useRef<HTMLOListElement>(null);
  useSlideDown(list, entries ? keys.map((key) => `${number}|${key}`) : []);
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
    said =
      station.slot === LOCAL_SLOT
        ? 'No songs or shows are kept for this one.'
        : 'Nothing logged yet.';
  }

  const retry = Boolean(station && past?.error);
  // It goes when the songs come. With the keyboard on it, the paper's heading has that next.
  const words = useRef<HTMLParagraphElement>(null);
  const onRetry = useRef(false);
  const retryKey = useCallback((key: HTMLButtonElement | null) => {
    return () => {
      onRetry.current = key !== null && document.activeElement === key;
    };
  }, []);
  useLayoutEffect(() => {
    if (retry || !onRetry.current) return;
    onRetry.current = false;
    words.current?.parentElement
      ?.querySelector<HTMLElement>('.last10-head')
      ?.focus({ preventScroll: true });
  }, [retry]);
  const ruled = !station || !entries?.length;
  const used = ruled ? 1 + Number(retry) : (entries?.length ?? LINES);

  const flip = (side: Side) => {
    // Songs that were on the paper do not arrive again when it is turned back.
    written.current.is = true;
    lying.current = paper.current?.closest('.sheet-body') ?? paper.current?.parentElement ?? null;
    const sheet = paper.current?.closest<HTMLElement>('.sheet');
    if (sheet) turnOver(sheet, side === 'story' ? 1 : -1);
    setTurn({ slot, side, station: name });
  };

  // The sheet leaves room for its close key beside the first thing here, so this returns no box
  // of its own: the first thing is the heading.
  if (turned)
    return (
      <>
        <Heading key="story" text={`About ${name}`} />
        <div ref={paper}>
          <About line={line} story={story} failed={failed} onBack={() => flip('songs')} />
        </div>
      </>
    );

  return (
    <>
      <Heading key="songs" text={station ? `${station.name}: the last 10` : 'The last 10'} />
      {line !== null && name ? (
        <div ref={paper}>
          <ChooseLine station={name} line={line} onTurn={() => flip('story')} />
        </div>
      ) : !ready && !station ? (
        // Its room, before the answer that says whose line it is: the paper should not grow.
        <div className="last10-choose" aria-hidden="true" />
      ) : null}
      {/* Always in the page, so a screen reader hears it change. Not role="status": the shell's
          one toast owns that role. */}
      <p className="last10-said" ref={words} data-ruled={ruled || undefined} aria-live="polite">
        {said}
      </p>
      {station && past && retry ? (
        <div className="last10-try">
          <Key
            ref={retryKey}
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
        <ol
          key={station.slot}
          ref={list}
          className="last10-list"
          data-written={written.current.is || undefined}
          aria-label={`${station.name}, newest first`}
        >
          {entries.map((entry, i) => (
            <Row
              key={`${station.slot}|${keys[i]}`}
              entry={entry}
              station={station.name}
              onNow={i === lineOnNow(entries, onAir)}
              now={now}
              place={i}
            />
          ))}
        </ol>
      ) : null}
      {Array.from({ length: LINES - used }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: blank lines, all alike
        <div key={i} className="last10-blank" aria-hidden="true" />
      ))}
      <p className="last10-hint">{HINT}</p>
    </>
  );
}
