// The strip's small pure helpers: what it says, kept apart from how it looks so tests can ask.
import { isSong, type OnAir, type Progress, type Station } from '../../api';

/** "2:08": minutes and seconds, for the time under the bar. */
export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "2:08 / 4:07". Never past the song's length, never before its start. */
export function timeText(p: Progress, duration: number): string {
  return `${mmss(Math.min(duration, Math.max(0, p.elapsed)))} / ${mmss(duration)}`;
}

const DAY = 24 * 60 * 60;

/**
 * When a show ends, in the fewest words: "9 PM", "9:30 PM", "noon", "midnight". The day comes
 * first ("Tue noon") only when the end is more than 24 hours away from `now`.
 */
export function endLabel(end: number, now: number, locale?: string): string {
  const d = new Date(end * 1000);
  const hours = d.getHours();
  const minutes = d.getMinutes();
  let when: string;
  if (minutes === 0 && hours === 0) when = 'midnight';
  else if (minutes === 0 && hours === 12) when = 'noon';
  else {
    when = d.toLocaleTimeString(
      locale ?? [],
      minutes === 0 ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' },
    );
  }
  if (end - now <= DAY) return when;
  return `${d.toLocaleDateString(locale ?? [], { weekday: 'short' })} ${when}`;
}

/**
 * Programmes with "with" in their own name. The guide does not mark them: `tidy` in onair/schedule.py
 * leaves out a host whom the title already names, as it does for a show with its host after it.
 */
const NAMED_WITH = new Set(['travel with rick steves', 'the middle with jeremy hobson']);

/** A show's name without its host: "El Sonido with Albina Cabrera" is "El Sonido". */
export function bare(name: string): string {
  if (NAMED_WITH.has(name.trim().toLowerCase())) return name.trim();
  return name.replace(/\s+with\s+.+$/i, '').trim();
}

/**
 * The line at the foot of the strip (and nowhere else): the show on now and when it ends. "World Cafe until 9 PM".
 * Where the schedule is a guess it says "usually", and with no known end it is the name alone;
 * an end time is never made up. No hosts and no next show: those are in the Guide.
 */
export function footLine(st: Station, now: number, locale?: string): string {
  const on = st.on_now;
  if (on?.always) return '';
  if (!on) {
    // No schedule for it: the feed's own show name, if it gives one and it is not the song line.
    return st.kind !== 'programme' && isSong(st) && st.show ? bare(st.show) : '';
  }
  const name = bare(on.title);
  if (on.open || on.end === undefined) return name;
  return `${name} ${on.usual ? 'usually until' : 'until'} ${endLabel(on.end, now, locale)}`;
}

/**
 * "No speakers are on": the Mac's page, and no streamer answers, so nothing can play.
 * The same fact the station keys use to say "The speakers are off or not answering" (no key can
 * play), and never while the first answer is loading, when the server cannot be reached, or on the
 * public site, which has no house.
 */
export function noSpeakers(
  o: Pick<OnAir, 'ready' | 'connection' | 'inHouse' | 'switching' | 'stations' | 'playing'>,
): boolean {
  return (
    o.ready &&
    o.connection === 'ok' &&
    o.inHouse &&
    !o.switching &&
    !o.playing &&
    o.stations.length > 0 &&
    o.stations.every((s) => !s.canPlay && !s.tuning)
  );
}

/** At the strip's foot, in the show's place, while a sound that stopped by itself is got back. */
export const CATCHING_UP = 'Catching up';

/** `loading`: the first answer is not in, so the strip does not yet know, and says nothing. */
export type StripState = 'loading' | 'playing' | 'tuning' | 'stopped' | 'quiet';

/**
 * What a screen reader is told when the song changes. It is the same words for the whole of a
 * song, so the live region speaks once per song and not on every tick of the progress. It is
 * empty while tuning, when stopped and before the first answer.
 */
export function announcement(
  state: StripState,
  st: Pick<Station, 'name' | 'title' | 'artist' | 'kind' | 'note'> | null,
  paused = false,
  catching = false,
): string {
  // The ON AIR light says "Off air" and "Tuning in" itself: saying them here too reads them twice.
  if (state === 'quiet') return 'No speakers are on';
  if (state !== 'playing' || !st) return '';
  if (paused) return `Paused on ${st.name}`;
  if (catching) return `${st.name} went quiet. ${CATCHING_UP}`;
  if (!st.title) return `${st.name} is on`;
  if (isSong(st)) {
    return `Now playing ${st.title}${st.artist ? ` by ${st.artist}` : ''} on ${st.name}`;
  }
  return `${st.name}: ${st.title}`;
}
