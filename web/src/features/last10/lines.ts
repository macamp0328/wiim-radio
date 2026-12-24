import { type HistoryEntry, type StationRow, songKey } from '../../api';
import { SLIP_LINES } from './slip';

/** What is written on the slip: the first songs of the list, or what is on now until they come. */
export function songLines(station: StationRow | null | undefined, past?: HistoryEntry[]): string[] {
  if (past?.length) return past.slice(0, SLIP_LINES).map((entry) => entry.title ?? '');
  return station?.title ? [station.title] : [];
}

/**
 * Which line is the song on the card: the first, or the second while a listener has not come to the
 * newest yet (#273). -1 for neither.
 */
export function lineOnNow(entries: readonly HistoryEntry[], onAir: string | null): number {
  if (onAir === null) return -1;
  return entries.slice(0, 2).findIndex((e) => songKey(e.title, e.artist) === onAir);
}
