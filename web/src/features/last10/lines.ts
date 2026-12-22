import type { HistoryEntry, StationRow } from '../../api';
import { SLIP_LINES } from './slip';

/** What is written on the slip: the first songs of the list, or what is on now until they come. */
export function songLines(station: StationRow | null | undefined, past?: HistoryEntry[]): string[] {
  if (past?.length) return past.slice(0, SLIP_LINES).map((entry) => entry.title ?? '');
  return station?.title ? [station.title] : [];
}
