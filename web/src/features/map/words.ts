// The words on the signal map: the sentence under it.
import type { DeviceWord } from '../../api';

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
