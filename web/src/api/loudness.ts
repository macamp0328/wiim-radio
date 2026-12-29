// Evening the stations out (#247). Stations run at different levels, so a change of station can
// jump in volume. A station louder than the target is turned down to it by one fixed step, set on
// the audio element before its stream is asked for. Nothing is ever turned up, so a quieter
// station, and one nobody has measured, plays as it is. The figures are the server's
// (`onair/stations.py`, `docs/station-loudness.md`). An iPhone ignores an element's volume.

import { evened } from './evened';

/** The level a louder station is brought down to, in LUFS. */
export const TARGET_LUFS = -18;

/** The volume, 0 to 1, that a station's stream is played at, given its `loudness` in LUFS. */
export function volumeFor(loudness: number | undefined, publicSite: boolean): number {
  if (!evened(publicSite) || loudness === undefined) return 1;
  // The element's volume multiplies the sound, so a step of N dB is 10 to the power of N/20.
  return Math.min(1, 10 ** ((TARGET_LUFS - loudness) / 20));
}
