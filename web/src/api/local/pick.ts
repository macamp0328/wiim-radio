// Your local NPR station (#38): which one a visitor gets, from a list of our own (stations.json),
// and the key's row. The public site only, and never chosen for anyone outside the USA. The choice is
// made here, in the page, from the rough point the answer already carries: nothing asks anybody.
import type { NowAnswer, Place, Station } from '../types';
import list from './stations.json';

/** Its key's number: far above the lineup's, so no station of the house can be taken for it.
 *  `hosted/api.py` counts its plays under this number too. */
export const LOCAL_SLOT = 99;

export interface LocalStation {
  /** Call letters, which are also how it is matched with a station already on a key. */
  call: string;
  mhz: number;
  /** The station's own name. */
  name: string;
  city: string;
  /** The city's point, and how far from it the station is offered. */
  lat: number;
  lon: number;
  reach_km: number;
  /** The direct stream, https all the way, and its format measured from the audio. */
  url: string;
  quality: string;
  /** The station's own site. */
  site: string;
  /** The page that named the stream, and the day the entry was checked. */
  source: string;
  checked: string;
}

export const LOCAL_STATIONS: readonly LocalStation[] = list.stations;

type Point = Pick<Place, 'lat' | 'lon'>;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Kilometres between two points on the globe. */
export function km(a: Point, b: Point): number {
  const half = (x: number) => Math.sin(radians(x) / 2) ** 2;
  const h =
    half(b.lat - a.lat) + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * half(b.lon - a.lon);
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The station whose area holds the point, the nearest if several do. None in reach: null. */
export function pickLocal(
  at: Point,
  stations: readonly LocalStation[] = LOCAL_STATIONS,
): LocalStation | null {
  let best: LocalStation | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const station of stations) {
    const away = km(at, station);
    if (away <= station.reach_km && away < least) {
      best = station;
      least = away;
    }
  }
  return best;
}

/** Whether these call letters are on a key already (WUNC in Durham). KUT is not KUTX. */
export const onAKey = (call: string, stations: readonly Pick<Station, 'name'>[]): boolean =>
  stations.some((s) => s.name.split(/[\s-]/).includes(call));

/** "KCFR 90.1", as the lineup names its stations. */
export const localName = (station: LocalStation): string =>
  `${station.call} ${station.mhz.toFixed(1)}`;

/**
 * The station's row, as the server would send one. No songs or shows: its own name stands where a
 * programme's would, so there is nothing to save or share. `near` is the visitor's city.
 */
export function localRow(station: LocalStation, near: string): Station {
  return {
    slot: LOCAL_SLOT,
    preset: false,
    name: localName(station),
    city: `NPR near ${near || station.city}`,
    tag: 'NPR',
    quality: station.quality,
    url: station.url,
    logo: '',
    look: {
      // no station colour: nobody picked it (`white` wins over the hue)
      white: true,
      hue: 75,
      lightness: 0.9,
      pulse: { kind: 'breathe', period: 4 },
      lat: station.lat,
      lon: station.lon,
      zone: '',
      frequency: station.mhz,
      signal: true,
    },
    stale: false,
    title: station.name,
    kind: 'programme',
  };
}

/** A station chosen for this page, and the city it was chosen near. */
export interface Local {
  station: LocalStation;
  near: string;
}

/** The choice for this answer: null on the house's page, abroad, with no place, or none in reach. */
export function chooseLocal(answer: NowAnswer): Local | null {
  if (answer.devices || answer.abroad === true || !answer.listener) return null;
  const station = pickLocal(answer.listener);
  return station ? { station, near: answer.listener.city } : null;
}

/** The answer with the local station as its last row, unless it is on a key already. */
export function withLocal(answer: NowAnswer, local: Local | null): NowAnswer {
  if (!local || answer.devices || onAKey(local.station.call, answer.stations)) return answer;
  return { ...answer, stations: [...answer.stations, localRow(local.station, local.near)] };
}
