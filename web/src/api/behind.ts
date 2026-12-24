// Which song is this listener hearing? A station's sound reaches a listener some seconds after the
// live end of its stream, and how many is a matter of the station's server (2 to 32) and of every
// stall since. The server says when the song on its card reached the live end (`live_at`) and what
// was on before; the page goes over from one to the other when its own listener does (#273).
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
  return { ...row, ...st.before };
}
