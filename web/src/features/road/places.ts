// Where the stations stand on the road map, in kilometres from the top left of the country's own box, and
// how far each is heard. Everything comes from the station's own row, so a new station is here by itself.
import type { Look, StationRow } from '../../api';
import { shortName } from '../keys/what';
import { KM, onTheMap, project } from '../map/geo';
import { airOf } from '../screensaver/air';

export interface Spot {
  x: number;
  y: number;
}

export interface Place extends Spot {
  slot: number;
  name: string;
  /** Without the numbers: "WXYC", "Dave FM". */
  short: string;
  city: string;
  look: Look;
  /** Kilometres. */
  reach: number;
}

/**
 * For a station whose signal nobody has looked up (`air.ts` gives no figure): 10 miles, about a small
 * city's own station. Small on purpose, so that the road never claims more than is known.
 */
export const UNKNOWN_REACH = 16;

/** A place on the Earth, in this map's kilometres. */
export function spotOf(lat: number, lon: number): Spot {
  const p = project(lat, lon);
  return { x: p.x / KM, y: p.y / KM };
}

/** Where the trip begins when nothing plays: Chapel Hill, with two stations on one mast. */
export const CHAPEL_HILL: Spot = spotOf(35.91, -79.06);

/** Every station with a place in the lower 48. The local one (#38) has none, so it is on no map. */
export function placesOf(stations: readonly StationRow[]): Place[] {
  return stations.flatMap((st): Place[] => {
    const { look } = st;
    if (look?.lat === undefined || look.lon === undefined) return [];
    if (!onTheMap(project(look.lat, look.lon))) return [];
    return [
      {
        slot: st.slot,
        name: st.name,
        short: shortName(st.name).replace(/^\d+\.\d\s+/, ''),
        city: st.city,
        look,
        reach: airOf(st.name).km ?? UNKNOWN_REACH,
        ...spotOf(look.lat, look.lon),
      },
    ];
  });
}
