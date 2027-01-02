// Where the stations stand on the road map, in kilometres from the top left of the country's own box, and
// how far each is heard. Everything comes from the station's own row, so a new station is here by itself.
import type { Place as Listener, Look, StationRow } from '../../api';
import { shortName } from '../keys/what';
import { KM, onTheMap, placeOn, project } from '../map/geo';
import { airOf } from '../screensaver/air';

export interface Spot {
  x: number;
  y: number;
}

/** Where a bike stands, and which way it looks. */
export type Bike = Spot & { turn: number };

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

/** Where the ride begins when nothing plays and home is not known: Chapel Hill, with two stations on one mast. */
export const CHAPEL_HILL: Spot = spotOf(35.91, -79.06);

/** Beside a mast, not on it. */
const beside = (mast: Spot): Spot => ({ x: mast.x + 6, y: mast.y + 9 });
/** A mast this close (km) to home would stand on the bike: a listener's place is only good to their city. */
const ON_THE_MAST = 10;
/** The rough shore is good to this many kilometres, so a harbour town may seem to lie in the sea. */
const SHORE_ERROR = 24;

/** The listener's own place, as the signal map draws it. Null when it is not known or not in the lower 48. */
function homeOf(
  listener: Listener | null,
  places: readonly Place[],
  landBy: (x: number, y: number, most: number) => Spot | null,
): Spot | null {
  if (!listener || !Number.isFinite(listener.lat) || !Number.isFinite(listener.lon)) return null;
  const { at, off } = placeOn(listener.lat, listener.lon);
  if (off) return null;
  const home = { x: at.x / KM, y: at.y / KM };
  // The map's box has some of Canada and Mexico in it.
  if (!landBy(home.x, home.y, SHORE_ERROR)) return null;
  const mast = places.find((s) => Math.hypot(s.x - home.x, s.y - home.y) < ON_THE_MAST);
  return mast ? beside(mast) : home;
}

/**
 * Where the bike stands when the ride is opened (Miles, 1 Jan 2027: "current station or home"). `guess`:
 * nothing plays and home is not known yet, so it may still come.
 */
export function startOf(
  places: readonly Place[],
  playing: number | null,
  listener: Listener | null,
  landBy: (x: number, y: number, most: number) => Spot | null,
): { at: Spot; guess: boolean } {
  const on = places.find((s) => s.slot === playing);
  if (on) return { at: beside(on), guess: false };
  const home = homeOf(listener, places, landBy);
  return home ? { at: home, guess: false } : { at: beside(CHAPEL_HILL), guess: true };
}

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
