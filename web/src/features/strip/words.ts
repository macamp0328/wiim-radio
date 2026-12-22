// The strip's small pure helpers: what it says, kept apart from how it looks so tests can ask.
import { isSong, type Mode, type Progress, type Station, showName, thenLine } from '../../api';

/** "2:08": minutes and seconds, for the time under the bar. */
export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "2:08 / 4:07". Never past the song's length, never before its start. */
export function timeText(p: Progress, duration: number): string {
  return `${mmss(Math.min(duration, Math.max(0, p.elapsed)))} / ${mmss(duration)}`;
}

/**
 * Two or three letters for the logo square when a station has no logo (or it will not load):
 * "The Current" is TC, "KUTX" is KU, "WYEP 91.3" is WY.
 */
export function markOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const named = words.filter((w) => !/^\d+$/.test(w));
  const use = named.length ? named : words;
  if (use.length > 1) {
    return use
      .slice(0, 3)
      .map((w) => w.charAt(0))
      .join('')
      .toUpperCase();
  }
  return (use[0] ?? '?').slice(0, 2).toUpperCase();
}

/** Where the sound is going, in one short word, for the plate. */
export function whereLabel(mode: Mode): string {
  return mode === 'house' ? 'House' : 'Phone';
}

/**
 * The line at the foot of the strip: the programme on now, then what follows.
 * "Radio Heartland. Until 5:00 PM, then The Local Show". Empty when the guide has nothing.
 */
export function showLine(st: Station): string {
  const on = st.on_now;
  // A station that is one programme around the clock has no show to name. A programme that
  // stands where the song would is already on the song line, so it is not said twice.
  let lead = '';
  if (on && !on.always) lead = showName(on);
  else if (!on && st.kind !== 'programme' && isSong(st) && st.show) lead = st.show;
  const then = thenLine(st);
  return lead && then ? `${lead}. ${then}` : lead || then;
}

export type StripState = 'playing' | 'tuning' | 'stopped';

/**
 * What a screen reader is told when the song changes. It is the same words for the whole of a
 * song, so the live region speaks once per song and not on every tick of the progress. It is
 * empty while tuning and when stopped.
 */
export function announcement(
  state: StripState,
  st: Pick<Station, 'name' | 'title' | 'artist' | 'kind' | 'note'> | null,
): string {
  // The ON AIR light says "Off air" and "Tuning in" itself: saying them here too reads them twice.
  if (state !== 'playing' || !st) return '';
  if (!st.title) return `${st.name} is on`;
  if (isSong(st)) {
    return `Now playing ${st.title}${st.artist ? ` by ${st.artist}` : ''} on ${st.name}`;
  }
  return `${st.name}: ${st.title}`;
}
