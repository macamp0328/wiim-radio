// Small pure helpers every feature shares, kept in one place so the pieces agree.
import type { OnAir } from './store';
import type { Device, Show, Station } from './types';

// ---- songs: how a song is matched to the saved list ----

/** Words left out when songs are compared. Pinned by the unit test here. */
export const SONG_FILLER: ReadonlySet<string> = new Set(['the', 'a', 'and']);

/**
 * The words of a title or an artist that count when comparing songs: no accents, no case, nothing
 * in brackets, nothing after "feat", no filler. Same rules as `onair/saved.py` (`words`).
 */
export function songWords(text: unknown): string[] {
  let s = String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  s = s.replace(/[([].*?[)\]]/g, ' ');
  s = s.split(/\b(?:feat|ft|featuring)\b/)[0] ?? '';
  const found = s.match(/[\p{L}\p{N}_]+/gu) ?? [];
  return found.filter((w) => !SONG_FILLER.has(w));
}

/**
 * A key that is the same for the same song however it is spelled ("The Cure" and "Cure",
 * "Song (Remastered)" and "Song"), to see whether it is already saved. Matches `normalize_song_key`
 * on the server.
 */
export function songKey(title: unknown, artist: unknown): string {
  const found = Array.from(new Set([...songWords(title), ...songWords(artist)])).sort();
  return found.length
    ? found.join(' ')
    : String(title ?? '')
        .trim()
        .toLowerCase();
}

/** True for a row that is a song, not a programme name: it can be saved and shared. */
export function isSong(row: { title?: string; kind?: string; note?: string }): boolean {
  return Boolean(row.title) && !row.note && row.kind !== 'programme';
}

/** The server's note for a feed that has not answered for too long (`onair/live.py`, `settle`). */
const NO_FEED = 'Feed unavailable';

/**
 * A station whose songs cannot be had says its programme, where the guide knows it (#539), as a
 * station with a programme and no song does. The status screen still says that the feed is failing:
 * it reads the feed's health, not this row.
 */
export function orProgramme<T extends Pick<Station, 'title' | 'kind' | 'note' | 'on_now'>>(
  row: T,
): T {
  if (row.note !== NO_FEED || !row.on_now?.title) return row;
  const { note: _, ...rest } = row;
  return { ...rest, title: showName(row.on_now), kind: 'programme' } as T;
}

// ---- addresses ----

/** A logo the page holds itself, as the server names it (`Station.web_logo` in onair/stations.py). */
const OWN_LOGO = /^logos\/[a-z0-9-]+\.webp$/;

/**
 * The address if it is a plain http or https one, or one of the page's own logos, else null. Check
 * every logo and cover with it.
 */
export function safeHref(u: unknown): string | null {
  return typeof u === 'string' && (/^https?:\/\//i.test(u) || OWN_LOGO.test(u)) ? u : null;
}

// ---- time ----

/** Seconds a full pie stays up after a song should have ended. */
export const PIE_GRACE = 120;

export interface Progress {
  /** Seconds since the song started (negative if the feed is early). */
  elapsed: number;
  /** Seconds left (negative once it should be over). */
  left: number;
  /** 0 to 1. */
  part: number;
  /** Past 85 percent: the pie turns to its late colour. */
  late: boolean;
  /** Far outside the song: draw no pie. */
  hidden: boolean;
  /** "About 2 minutes left", for the title and the screen reader. */
  label: string;
}

/**
 * How far through its song a station is, by the server's clock (`serverNow`, from the store).
 * Feeds are rough (DJs log late, streams lag), so this is a hint and goes away once the song is
 * well past its length. Null for a station with no song start or length (news, most scrapers).
 */
export function songProgress(
  st: Pick<Station, 'started' | 'duration'>,
  serverNow: number,
): Progress | null {
  if (!st.started || !st.duration) return null;
  const elapsed = serverNow - st.started;
  const left = st.duration - elapsed;
  const part = Math.min(1, Math.max(0, elapsed / st.duration));
  const label =
    left <= 0
      ? 'Song should be over'
      : left < 30
        ? 'Almost over'
        : left < 90
          ? 'About a minute left'
          : `About ${Math.round(left / 60)} minutes left`;
  return {
    elapsed,
    left,
    part,
    late: part >= 0.85,
    hidden: elapsed < -PIE_GRACE || left < -PIE_GRACE,
    label,
  };
}

type When = { locale?: string; now?: Date };

const SHAPES = {
  time: { hour: 'numeric', minute: '2-digit' },
  hour: { hour: 'numeric' },
  weekday: { weekday: 'short' },
  date: { month: 'short', day: 'numeric' },
  day: { weekday: 'short', day: 'numeric', month: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * Kept, because making one is slow and the Guide wants hundreds of times at once. Each holds the time zone it was
 * made in, so they are made again once the page comes back into view: the phone may have travelled.
 */
const formats = new Map<string, Intl.DateTimeFormat>();
globalThis.document?.addEventListener('visibilitychange', () => formats.clear());

function inWords(d: Date, shape: keyof typeof SHAPES, { locale }: When): string {
  if (Number.isNaN(d.getTime())) return String(d); // which a format refuses with an error
  const key = `${shape} ${locale ?? ''}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale ?? [], SHAPES[shape]);
    formats.set(key, format);
  }
  return format.format(d);
}

/** "3:41 PM", with the weekday in front when it was not today. */
export function clock(seconds: number, opts: When = {}): string {
  const d = new Date(seconds * 1000);
  const now = opts.now ?? new Date();
  const t = inWords(d, 'time', opts);
  return d.toDateString() === now.toDateString() ? t : `${inWords(d, 'weekday', opts)} ${t}`;
}

/**
 * When something happened, for a list row: "3:41 PM" today, "Sat 3:41 PM" within the last six
 * days, else "Dec 5, 3:41 PM". Takes seconds, or a date string; anything else comes back as text.
 */
export function formatWhen(val: number | string | null | undefined, opts: When = {}): string {
  if (!val) return '';
  let seconds: number;
  if (typeof val === 'number') {
    seconds = val;
  } else {
    const ms = Date.parse(val);
    if (Number.isNaN(ms)) return String(val);
    seconds = ms / 1000;
  }
  const d = new Date(seconds * 1000);
  const now = opts.now ?? new Date();
  const t = inWords(d, 'time', opts);
  if (d.toDateString() === now.toDateString()) return t;
  const ageMs = now.getTime() - d.getTime();
  if (ageMs >= 0 && ageMs < 6 * 24 * 60 * 60 * 1000) {
    return `${inWords(d, 'weekday', opts)} ${t}`;
  }
  return `${inWords(d, 'date', opts)}, ${t}`;
}

/**
 * The station on the deck is held without a sound, and Play is wanted: paused on this phone, or on
 * the TV it casts to.
 */
export function heldQuiet(o: Pick<OnAir, 'place' | 'phone' | 'cast'>): boolean {
  if (o.place === 'tv') return o.cast.status === 'paused';
  return o.place === 'phone' && o.phone.status === 'paused';
}

/** "3 PM". */
export function hourLabel(seconds: number, opts: When = {}): string {
  return inWords(new Date(seconds * 1000), 'hour', opts);
}

/** "Mon, 21 Dec". */
export function dayLabel(seconds: number, opts: When = {}): string {
  return inWords(new Date(seconds * 1000), 'day', opts);
}

/** A show's name, with its host when it has one: "The Roadhouse with Greg Vandy". */
export function showName(show: Pick<Show, 'title' | 'host'>): string {
  return show.title + (show.host ? ` with ${show.host}` : '');
}

/** Under a station's programme: "Until 5:00 PM, then Roots & Rhythm". Empty when the guide has nothing. */
export function thenLine(st: Pick<Station, 'on_now' | 'up_next'>, opts: When = {}): string {
  const { on_now: on, up_next: next } = st;
  const coming = next ? (next.usual ? 'usually ' : '') + showName(next) : '';
  if (on && !on.open && on.end !== undefined) {
    return `${on.usual ? 'Usually until ' : 'Until '}${clock(on.end, opts)}${coming ? `, then ${coming}` : ''}`;
  }
  return next ? `At ${clock(next.start, opts)}: ${coming}` : '';
}

// ---- streamers ----

/** The streamer that leads the group, if the house has one. */
export function leaderOf(devices: readonly Device[] | undefined): Device | null {
  return devices?.find((d) => d.leader) ?? null;
}

/**
 * What a streamer is doing ("play", "stop", "load"...), or undefined when nobody here can say.
 * Ask this, never `d.state`: a follower says "stop" for itself while it plays the leader's sound,
 * so the leader answers for it. One that follows some other group is not known to play.
 */
export function stateOf(d: Device, leader: Device | null): string | undefined {
  if (!d.ok) return undefined;
  if (d.leader) return d.state;
  if (d.synced) return leader?.ok ? leader.state : undefined;
  return d.grouped ? undefined : d.state;
}

export type Lamp = 'synced' | '';

/** One streamer's place in the group, for its pill: the lamp class and the word. */
export function describeDevice(d: Device): [Lamp, string] {
  if (!d.ok) return ['', 'offline'];
  if (d.leader) return ['synced', 'leads'];
  return d.synced ? ['synced', 'in sync'] : ['', 'not in group'];
}

/** What the Status screen has to say about a streamer that is on, if anything. */
export function needsLook(d: Device): '' | 'firmware changed' | 'presets behind' {
  if (!d.ok) return '';
  if (d.firmware?.problems?.length) return 'firmware changed';
  return d.presets?.behind ? 'presets behind' : '';
}

// ---- Christmas ----

/**
 * The server says a station's Christmas badge (`onair/badges.py`). It wears the tree on its key,
 * and a Santa hat on the map and the screensaver.
 */
export function wearsTree(st: Pick<Station, 'badges'>): boolean {
  return st.badges?.some((badge) => badge.id === 'christmas') ?? false;
}

/**
 * Draw this station as playing. A station waiting for its first tap (#297) has its key down and is
 * in the strip with Play, and nothing else on the page may say it plays.
 */
export function sounds(st: { playing: boolean; ready?: boolean }): boolean {
  return st.playing && !st.ready;
}
