import type { StationRow } from '../../api';
import { PLACES, type Spot } from './places';

export interface Want {
  tea: number;
  odd: number;
}

export interface Placed {
  station: StationRow;
  spot: Spot;
  range: number;
  /** A programme moved it from where its station usually sits. */
  moved: boolean;
}

/** As a guide writes a name, and as we do: capitals and the shape of an apostrophe do not count. */
const plain = (name: string) => name.toLowerCase().replaceAll('’', "'").trim();

/** Where a station sits now, or null for one nobody has placed. */
export function placed(station: StationRow): Placed | null {
  const place = PLACES[station.name];
  if (!place) return null;
  const title = plain(station.on_now?.title ?? '');
  const show = Object.entries(place.shows ?? {}).find(([name]) => title.startsWith(plain(name)));
  return { station, spot: show?.[1] ?? place, range: place.range, moved: Boolean(show) };
}

/** How far a station is from what was asked. One that ranges reaches further. */
function far({ spot, range }: Placed, want: Want): number {
  if (spot.talk) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.hypot(spot.tea - want.tea, spot.odd - want.odd) - (range - 1) * 4);
}

/** The three who step out, the nearest first. Talkers have their own side of the switch. */
export function pickThree(
  stations: readonly StationRow[],
  want: Want,
  talk: boolean,
): readonly Placed[] {
  const there = stations.flatMap((st) => {
    const one = placed(st);
    return one && Boolean(one.spot.talk) === talk ? [one] : [];
  });
  if (!talk) there.sort((a, b) => far(a, want) - far(b, want) || a.station.slot - b.station.slot);
  return there.slice(0, 3);
}
