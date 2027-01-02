// What stands on the wall, and in which order: the deck's stations as the lineup has them, never a list
// of our own. words.ts says which belong together.
import { LOCAL_SLOT, type StationRow } from '../../api';
import { chooseLine } from '../../stories';
import { GROUPS, INSTEAD } from './words';

export interface Group {
  /** Null: no groups, the deck's order. */
  title: string | null;
  stations: StationRow[];
}

/** The line to choose by. Null for a station with no story. */
export const lineOf = (name: string): string | null => {
  const line = chooseLine(name);
  return line && (INSTEAD[name] ?? line);
};

/** Every station on the deck but the local one (#38), which nobody picked: it has no line and no story. */
export function wallOf(all: readonly StationRow[], grouped: boolean): Group[] {
  const stations = all.filter((st) => st.slot !== LOCAL_SLOT);
  if (!grouped) return stations.length ? [{ title: null, stations }] : [];
  const last = GROUPS.length - 1;
  const groupOf = (st: StationRow) => {
    const at = GROUPS.findIndex((group) => group.stations.includes(st.name));
    return at < 0 ? last : at;
  };
  return GROUPS.map(({ title }, i) => ({
    title,
    stations: stations.filter((st) => groupOf(st) === i),
  })).filter((group) => group.stations.length > 0);
}
