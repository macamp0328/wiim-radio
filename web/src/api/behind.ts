// Which song is this listener hearing? A station's sound reaches a listener some seconds after the
// live end of its stream, and how many is a matter of the station's server (2 to 32) and of every
// stall since. The server says when the song on its card reached the live end (`live_at`) and what
// was on before; the page goes over from one to the other when its own listener does (#273).
import { songKey } from './helpers';
import type { Station } from './types';

/** The farthest behind that is believed. Past this the sum is likelier wrong than the listener late. */
export const FARTHEST_S = 90;

/** What belongs to the song on a row, and goes with it. */
const OF_THE_SONG = [
  'title',
  'artist',
  'album',
  'show',
  'art',
  'art_large',
  'kind',
  'note',
  'started',
  'duration',
  'badges',
] as const;

/**
 * Seconds from the live end to this listener. `late` is what the player here has lost since it
 * asked for the stream (`PhoneAudio.late`), or null for a station that is not playing here: then it
 * is where someone who pressed it now would start. Null when the station's start is not known.
 */
export function behindLive(st: Station, late: number | null): number | null {
  if (st.starts_behind === undefined) return null;
  return Math.min(FARTHEST_S, Math.max(0, st.starts_behind + (late ?? 0)));
}

/** When this listener comes to the song on the row, by the server's clock. Null: at once. */
export function reachesAt(st: Station, behind: number | null): number | null {
  if (behind === null || !st.live_at || !st.before?.title) return null;
  return st.live_at + behind;
}

/** The row as this listener hears it: with the song before on it until theirs is over. */
export function asHeard(st: Station, behind: number | null, serverNow: number): Station {
  const at = reachesAt(st, behind);
  if (at === null || serverNow >= at) return st;
  const row: Station = { ...st };
  for (const key of OF_THE_SONG) delete row[key];
  return { ...row, ...(st.badges && { badges: st.badges }), ...st.before };
}

/**
 * `asHeard` that never goes back. The server's time for a song may move later from one answer to the
 * next (its stream had not come to it yet), and a listener who has the new song on their card must
 * not see the old one again. One for each page: what it remembers is what this listener has reached.
 */
export function createHearing(): typeof asHeard {
  const reached = new Map<string, string>(); // by station name: slots move
  return (st, behind, serverNow) => {
    const song = songKey(st.title, st.artist); // however it is spelled
    if (reached.get(st.name) === song) return st;
    const row = asHeard(st, behind, serverNow);
    if (row === st) reached.set(st.name, song);
    return row;
  };
}
