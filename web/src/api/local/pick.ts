// Your local NPR station (#38): one for each state, from a list of our own (stations.json), and the
// key's row. The public site only, never outside the USA, by the state the answer says. The choice is
// made here, in the page: nothing asks anybody.
import type { NowAnswer, Station } from '../types';
import list from './stations.json';

/** Its key's number: far above the lineup's, so no station of the house can be taken for it.
 *  `hosted/api.py` counts its plays under this number too. */
export const LOCAL_SLOT = 99;

export interface LocalStation {
  /** The state it is offered in: its two letters, as `/api/now` says them, */
  state: string;
  /** and its name as the key says it, after "NPR for". */
  area: string;
  /** Call letters, which are also how it is matched with a station already on a key. */
  call: string;
  mhz: number;
  /** The station's own name. */
  name: string;
  /** Where the station is, which may be far from the listener. */
  city: string;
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

/** Whether these call letters are on a key already (WUNC in Durham). KUT is not KUTX. */
export const onAKey = (call: string, stations: readonly Pick<Station, 'name'>[]): boolean =>
  stations.some((s) => s.name.split(/[\s-]/).includes(call));

/** "KCFR 90.1", as the lineup names its stations. */
export const localName = (station: LocalStation): string =>
  `${station.call} ${station.mhz.toFixed(1)}`;

/**
 * The station's row, as the server would send one. No songs or shows: its own name stands where a
 * programme's would, so there is nothing to save or share, and its city where an artist's would.
 */
export function localRow(station: LocalStation): Station {
  return {
    slot: LOCAL_SLOT,
    preset: false,
    name: localName(station),
    city: `NPR for ${station.area}`,
    tag: 'NPR',
    quality: station.quality,
    url: station.url,
    logo: '',
    look: {
      // no station colour: nobody picked it (`white` wins over the hue). No point: on no map.
      white: true,
      hue: 75,
      lightness: 0.9,
      pulse: { kind: 'breathe', period: 4 },
      zone: '',
      frequency: station.mhz,
      signal: true,
    },
    stale: false,
    title: station.name,
    artist: station.city,
    kind: 'programme',
  };
}

/** The station for this answer: null on the house's page, abroad, or for a state with none. */
export function chooseLocal(answer: NowAnswer): LocalStation | null {
  if (answer.devices || answer.abroad === true || !answer.state) return null;
  return LOCAL_STATIONS.find((s) => s.state === answer.state) ?? null;
}

/** The answer with the local station as its last row, unless it is on a key already. */
export function withLocal(answer: NowAnswer, local: LocalStation | null): NowAnswer {
  if (!local || answer.devices || onAKey(local.call, answer.stations)) return answer;
  return { ...answer, stations: [...answer.stations, localRow(local)] };
}
