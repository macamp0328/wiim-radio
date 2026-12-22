// "Just played" under the map (screen M): the last few songs of the station that is on, on the same
// paper as Last 10, with the same lines. The one on now is left to the strip above. The side panel
// of a wide window and the map on a phone (../map) both draw this one; each says in its own CSS how
// many of the songs it has room for.
import { useEffect } from 'react';
import { type HistoryEntry, songKey, useOnAir } from '../../api';
import { Paper } from '../../theme';
import '../last10/last10.css';
import { Row } from '../last10/Row';
import './wide.css';

/** The most earlier songs that are listed, as screen M draws. */
export const JUST_PLAYED = 2;

export function JustPlayed({ className }: { className?: string }) {
  const { playing, history, updated, serverNow, actions } = useOnAir();
  const slot = playing?.slot;

  // Ask when the station changes, and again with each new answer from the server, as Last 10 does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `updated` is when to ask again
  useEffect(() => {
    if (slot !== undefined) void actions.loadHistory(slot);
  }, [actions, slot, updated]);

  if (!playing) return null;
  const onAir = playing.title && !playing.stale ? songKey(playing.title, playing.artist) : null;
  const isOnAir = (entry: HistoryEntry, i: number) =>
    i === 0 && onAir !== null && songKey(entry.title, entry.artist) === onAir;
  const earlier = (history[playing.slot]?.data?.entries ?? [])
    .filter((entry, i) => !isOnAir(entry, i))
    .slice(0, JUST_PLAYED);
  if (!earlier.length) return null;

  const now = new Date(serverNow() * 1000);
  return (
    <Paper
      className={className ? `just-played ${className}` : 'just-played'}
      title={`${playing.name}: just played`}
      aria-label="Just played"
    >
      <ol className="last10-list">
        {earlier.map((entry, i) => (
          <Row
            key={`${playing.slot}|${entry.started || entry.seen}|${entry.title}`}
            entry={entry}
            station={playing.name}
            onNow={false}
            now={now}
            place={i}
          />
        ))}
      </ol>
    </Paper>
  );
}
