// Where things sit on the Guide's time grid, and what it says about a show. Pure functions, ported
// from today's page (house/static/dashboard.html: guideSpan, guideX, fitGuide, describeShow).
// Times are seconds since 1970; the listener's own clock and zone turn them into words.

import type { GuideStation, Show } from '../../api';
import { clock, showName } from '../../api';
import { shortName } from '../keys/what';

/** How wide an hour is (docs/design/source/phone.dc.html). About two and a half across a phone. */
export const PX_PER_HOUR = 112;
/** The width of the pinned station names. The same as --guide-names in guide.css. */
export const NAMES_PX = 92;

/** How often an open guide asks again. */
export const GUIDE_REFRESH_MS = 300_000;
/** How soon to ask again while the server is still reading the schedules (about 20 s after a start). */
export const GUIDE_WAIT_MS = 3000;
/** How soon to ask again after an ask that failed. */
export const GUIDE_RETRY_MS = 9000;

/** From the hour before now to the end of tomorrow, by the listener's clock. */
export function guideSpan(now: number): [from: number, to: number] {
  const from = new Date((now - 3600) * 1000);
  from.setMinutes(0, 0, 0);
  const to = new Date(now * 1000);
  to.setHours(0, 0, 0, 0);
  to.setDate(to.getDate() + 2);
  return [from.getTime() / 1000, to.getTime() / 1000];
}

/** How far along the grid a moment is, in pixels from the left of the hours (not of the names). */
export function xOf(seconds: number, from: number): number {
  return Math.round(((seconds - from) / 3600) * PX_PER_HOUR);
}

/**
 * Where the grid is scrolled to when it opens: the start of the hour it is now, as drawn, with the
 * now line still a few pixels in when the hour has only just begun.
 */
export function openAt(now: number, from: number): number {
  const hour = new Date(now * 1000);
  hour.setMinutes(0, 0, 0);
  return Math.max(0, Math.min(xOf(hour.getTime() / 1000, from), xOf(now, from) - 8));
}

/** A show's end. The server always sends one; a show without is drawn an hour long. */
export function endOf(show: Show): number {
  return show.end ?? show.start + 3600;
}

/** The narrowest end of a show worth drawing: its key is 5 px narrower, and a finger needs 40. */
const LEAST_CUT_PX = 45;

/**
 * Where a show sits, cut to the grid's span, or null when none of it is inside, or when the cut
 * leaves only a stub too narrow to tap. A show that is short in itself is still drawn.
 */
export function placeShow(
  show: Show,
  from: number,
  to: number,
): { left: number; width: number } | null {
  if (endOf(show) <= from || show.start >= to) return null;
  const left = Math.max(0, xOf(show.start, from));
  const right = Math.min(xOf(to, from), xOf(endOf(show), from));
  const cut = show.start < from || endOf(show) > to;
  if (cut && right - left < LEAST_CUT_PX) return null;
  return { left, width: right - left };
}

export function isOn(show: Show, now: number): boolean {
  return show.start <= now && now < endOf(show);
}

/** "3:40", for the corner of the ruler, which has no room for AM or PM. */
export function shortClock(seconds: number): string {
  return new Date(seconds * 1000)
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s*[ap]\.?\s?m\.?/i, '');
}

/**
 * What the corner says about the day: nothing while the now line is in view (the corner then has
 * the time), so that just after midnight, when the left edge is still in yesterday, it says the
 * time it is. `view` is how much of the hours can be seen, in pixels, from `at` on.
 */
export function cornerDay(at: number, now: number, view: number): ReturnType<typeof dayWord> {
  const x = xOf(now, at);
  return x >= 0 && x <= view ? '' : dayWord(at, now);
}

/** The day at the left edge when it is not today: the corner says it in place of the time. */
export function dayWord(at: number, now: number): '' | 'Yesterday' | 'Tomorrow' {
  // Noon to noon, so a 23 hour day still counts as one.
  const noon = (seconds: number) => new Date(seconds * 1000).setHours(12, 0, 0, 0);
  const days = Math.round((noon(at) - noon(now)) / 86_400_000);
  return days < 0 ? 'Yesterday' : days > 0 ? 'Tomorrow' : '';
}

/** "40 min", "2 hr", "2 hr 5 min", never "0 min". */
export function span(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

/** How far ahead a show still says how long until it starts. Past that its day and hour do. */
const SOON_SECONDS = 12 * 3600;

/** How long is left of a show, or until it starts. Empty for an end nobody gave. */
export function timeLeft(show: Show, now: number): string {
  if (show.start > now) {
    const wait = show.start - now;
    return wait < SOON_SECONDS ? `in ${span(wait)}` : '';
  }
  if (show.open) return '';
  return isOn(show, now) ? `${span(endOf(show) - now)} left` : 'finished';
}

/** The words of the box about one show. `host` and `more` are empty when there is nothing to say. */
export interface ShowCard {
  head: string;
  /** When it is on. It does not change while the box is open. */
  hours: string;
  /** How long is left, or until it starts. It ticks, so it is never read out by itself. */
  left: string;
  host: string;
  /** The station's own words, or why the show is a guess, or else what comes after it. */
  more: string;
}

/** The box about the show that was tapped, in `row`, the station it is on. */
export function showCard(row: GuideStation, show: Show, now: number): ShowCard {
  const at = { now: new Date(now * 1000) };
  // Without its frequency, as on the key beside it.
  const head = `${shortName(row.name)}: ${show.title}`;
  if (show.always) {
    const hours = 'One programme around the clock';
    return { head, hours, left: '', host: '', more: show.about ?? '' };
  }
  // The end names its day only when it is a day or more after the start, not for a midnight.
  const end = endOf(show);
  const until = clock(end, end - show.start < 86_400 ? { now: new Date(end * 1000) } : at);
  const hours = show.open
    ? `From ${clock(show.start, at)}, end not given`
    : `${clock(show.start, at)} to ${until}`;
  const named = show.host && !show.title.toLowerCase().includes(show.host.toLowerCase());
  const guess = show.usual
    ? `Usually. ${row.name} has not published this yet, so this is what it had on a week before.`
    : '';
  let more = [show.about ?? '', guess].filter(Boolean).join(' ');
  if (!more && !show.open) {
    // Nothing to say about it: what follows is worth knowing, and it is not made up.
    const next = row.shows.find((s) => s.start >= endOf(show));
    if (next && next.start - endOf(show) <= 120) {
      more = `Then ${next.usual ? 'usually ' : ''}${showName(next)}.`;
    }
  }
  return {
    head,
    hours,
    left: timeLeft(show, now),
    host: named ? `With ${show.host}` : '',
    more,
  };
}

/** What a screen reader is told about one show's block: what it is, and when. */
export function describeShow(
  station: string,
  show: Show,
  now: number,
): [head: string, text: string] {
  const at = { now: new Date(now * 1000) };
  const head = `${station}: ${showName(show)}`;
  if (show.always) return [head, 'One programme around the clock.'];
  const end = show.open ? 'an end the station has not given' : clock(endOf(show), at);
  const when = `${clock(show.start, at)} to ${end}`;
  return [
    head,
    show.usual
      ? `${when}. Usually. ${station} has not published this yet, so this is what it had on a week before.`
      : when,
  ];
}

/**
 * One station in the text version of the grid: what is on now and what is next. Empty for a
 * station with nothing to say (it has no guide), and "Reading the schedule" while one is coming.
 */
export function nowAndNext(row: GuideStation, now: number): string {
  if (!row.shows.length) return row.state === 'waiting' ? 'Reading the schedule' : '';
  const at = { now: new Date(now * 1000) };
  const named = (s: Show) => (s.usual ? 'usually ' : '') + showName(s);
  const on = row.shows.find((s) => isOn(s, now));
  const next = row.shows.find((s) => s.start >= (on ? endOf(on) : now));
  const parts: string[] = [];
  if (on) {
    const until = on.always
      ? ', around the clock'
      : on.open
        ? ''
        : `, until ${clock(endOf(on), at)}`;
    parts.push(`now ${named(on)}${until}`);
  }
  if (next) parts.push(`next at ${clock(next.start, at)}, ${named(next)}`);
  const said = parts.join('; ');
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/**
 * Where an arrow key goes. `rows` is every row's shows as drawn. Left and right walk along a row,
 * Home and End go to its ends, and up and down go to the next station that has shows, to what is
 * on there at the moment being looked at (`edge`, the time at the left of the view, or the start
 * of the show left behind, whichever is later). Null when there is nowhere to go.
 */
export function moveCursor(
  rows: readonly (readonly Show[])[],
  row: number,
  col: number,
  key: string,
  edge: number,
): [row: number, col: number] | null {
  const here = rows[row]?.[col];
  if (!here) return null;
  const last = (rows[row]?.length ?? 1) - 1;
  if (key === 'ArrowLeft') return col > 0 ? [row, col - 1] : null;
  if (key === 'ArrowRight') return col < last ? [row, col + 1] : null;
  if (key === 'Home') return [row, 0];
  if (key === 'End') return [row, last];
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
  const step = key === 'ArrowUp' ? -1 : 1;
  const moment = Math.min(Math.max(here.start, edge) + 60, endOf(here) - 1);
  for (let r = row + step; r >= 0 && r < rows.length; r += step) {
    const shows = rows[r] ?? [];
    if (!shows.length) continue;
    const away = (s: Show) => Math.max(s.start - moment, moment - endOf(s), 0);
    let best = 0;
    for (let i = 1; i < shows.length; i++) {
      const [was, is] = [shows[best], shows[i]];
      if (was && is && away(is) < away(was)) best = i;
    }
    return [r, best];
  }
  return null;
}
