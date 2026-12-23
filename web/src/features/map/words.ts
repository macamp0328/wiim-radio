// The words on the signal map: the sentence under it, and a station's spoken name.
import { type DeviceWord, type StationRow, wearsTree } from '../../api';
import { showsListeners } from '../keys/what';

/**
 * What a chip on the map and a face on the screensaver are called: what a tap does, then what the
 * picture shows (the Santa hat, the number listening).
 */
export function tuneName(st: StationRow): string {
  const name = `Tune ${st.name}${st.city ? `, ${st.city}` : ''}`;
  const hat = wearsTree(st) ? '. Christmas music' : '';
  const heard = showsListeners(st) ? `. ${st.listeners} listening` : '';
  return `${name}${hat}${heard}`;
}

export interface RouteWords {
  station: { name: string; city: string } | null;
  tuning: boolean;
  /** Where the sound comes out: "house", "phone" or "device" (`deviceWord`). */
  to: 'house' | DeviceWord;
  listener: { city: string } | null;
  /** The listener's city is off the drawing. */
  off: boolean;
}

/** The sentence under the map. With no place for the listener, it claims no route. */
export function routeLine({ station, tuning, to, listener, off }: RouteWords): string {
  if (!station) return 'Nothing is playing. Tap a station to bring it in.';
  const from = station.city || station.name;
  const far = listener && off ? ` Your network puts you near ${listener.city}, off this map.` : '';
  if (tuning) return `Tuning in ${station.name} from ${from}.${far}`;
  if (!listener) return `${station.name}, from ${from}.`;
  return `${from} to your ${to}, over the internet.${far}`;
}
