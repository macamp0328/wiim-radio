// Every answer the page reads and every action it can send, as the server sends them today.
// Read from house/dashboard.py (do_GET, do_POST, Cache.snapshot, status_payload, guide_payload,
// streamer_rows). Fields the server only sometimes sends are optional. Times are seconds since 1970.

/** What a station's light looks like while it plays. `period` is null for `steady` (no pulse). */
export interface Pulse {
  kind: 'breathe' | 'beat' | 'swing' | 'swell' | 'shimmer' | 'steady' | (string & {});
  period: number | null;
}

/** A station's own look, sent on every row of `/api/now` (merged in #64). `null` when it has none. */
export interface Look {
  hue: number;
  lightness: number;
  pulse: Pulse;
  /** Missing for the local station's key (#38), which has no point: it stands on no map. */
  lat?: number;
  lon?: number;
  /** An IANA time zone, like `America/Chicago`. */
  zone: string;
  /**
   * The station's FM frequency in MHz, for the tuning dial: null for a station with none, and
   * missing from a server that does not send it yet.
   */
  frequency?: number | null;
  /**
   * Whether the station is on the air itself, for an antenna to catch: false for a web-only channel,
   * null or missing where nothing says (an older server).
   */
  signal?: boolean | null;
  /** No station colour: the local station's key (#38), which nobody picked. Set by the page. */
  white?: boolean;
}

/** A programme from the station's schedule, as it appears in `on_now`, `up_next` and the Guide. */
export interface Show {
  start: number;
  /** Absent when the station has not given an end (`open`). */
  end?: number;
  title: string;
  host?: string;
  /** On `on_now`: the host can be said to be choosing the music. Absent from an older server. */
  picks?: boolean;
  /** The schedule is a guess from the week before. */
  usual?: boolean;
  /** One programme around the clock: the station itself, not a show. */
  always?: boolean;
  /** The end is not known. */
  open?: boolean;
  /** The station's own few words about the programme, plain text and short. Only on
      `/api/guide`: the cards' `on_now` and `up_next` never carry it. */
  about?: string;
}

/** Something worth showing on a station's key, such as the Christmas tree (#34). */
export interface Badge {
  id: 'christmas' | (string & {});
  /** Plain words, such as "Christmas music". */
  name: string;
  /** Why: "7 of the last 10 songs were Christmas music". */
  reason: string;
}

/** A key of a hosted site that is still locked: its place and its colours, and nothing it plays. */
export interface SleepingKey {
  slot: number;
  /** Null for a station with no look. */
  hue: number | null;
  lightness: number | null;
}

/** One station's row in `GET /api/now`: the lineup entry, its feed's answer and its programme. */
export interface Station {
  slot: number;
  /** Slots 1 to 12 are WiiM presets. Later ones are extra stations played by address. */
  preset: boolean;
  name: string;
  city: string;
  tag: string;
  /** What the streamers play. */
  quality: string;
  /** What `url` plays in a browser. Absent from a server older than 23 Dec 2026. */
  page_quality?: string;
  /** The direct stream address (what "This phone" plays). */
  url: string;
  /** The station's logo address (a whole one, or `logos/...` of the page's own), or empty. Check it with `safeHref`. */
  logo: string;
  look: Look | null;
  /**
   * How loud the stream at `url` is, in LUFS: closer to zero is louder (`loudness.ts`). Absent for a
   * station nobody has measured, and from an older server.
   */
  loudness?: number;
  /** The feed failed lately and this is its last good answer. */
  stale: boolean;
  // What the feed said. All absent when it said nothing.
  title?: string;
  artist?: string;
  album?: string;
  show?: string;
  /** Cover art address, when the feed gives one. */
  art?: string;
  /** A larger copy of `art` where its host should have one. It may not be there: then `art`. */
  art_large?: string;
  /** "programme": a programme name stands where a song would. Not a song, so it cannot be saved. */
  kind?: 'programme' | (string & {});
  /** When the song started, by the server's clock. */
  started?: number;
  /** Song length in seconds. */
  duration?: number;
  /** When the song reached the live end of the stream, by the server's clock, where that is known. */
  live_at?: number;
  /** What was on the card before it, for a listener who has not come to it yet (`behind.ts`). */
  before?: Pick<
    Station,
    | 'title'
    | 'artist'
    | 'album'
    | 'show'
    | 'art'
    | 'art_large'
    | 'badges'
    | 'kind'
    | 'started'
    | 'duration'
  >;
  /** Seconds behind the live end at which a new listener starts. Absent when not measured. */
  starts_behind?: number;
  /** "Feed unavailable" and the like, when there is no title. */
  note?: string;
  on_now?: Show;
  up_next?: Show;
  /** Worked out from the station's song log. Absent from a server older than the badges. */
  badges?: Badge[];
  /**
   * How many people are listening. The server does not send it today (issue #98), so the store
   * falls back to a sample number. Only a real number from the server is ever shown as real.
   */
  listeners?: number;
}

export interface Preset {
  behind: number;
  of: number;
  lines: string[];
  checked: number;
}

export interface Firmware {
  now: string;
  was: string;
  since: string;
  problems: string[];
}

/** One streamer in the house. A streamer that is off has only `ip`, `name`, `ok: false`, `error`. */
export interface Device {
  ip: string;
  name: string;
  ok: boolean;
  leader: boolean;
  error?: string;
  /** "play", "stop", "pause", "load"... A follower always says "stop": ask `stateOf` instead. */
  state?: string;
  title?: string;
  artist?: string;
  volume?: string;
  muted?: boolean;
  /** The streamer follows some leader: this house's when it is `synced` too. */
  grouped?: boolean;
  /** For a follower: it follows this house's leader. */
  synced?: boolean;
  /** For the leader while it plays: the slot it plays, or null when it is not one of ours. */
  slot?: number | null;
  presets?: Preset;
  firmware?: Firmware;
}

/** A station switch underway: the answer's `switching`, or the one this page started. */
export interface Switching {
  slot: number;
  name: string;
  started?: number;
}

export interface YouTubeStatus {
  connected: boolean;
  auth_expired: boolean;
  has_search: boolean;
  has_client: boolean;
  playlist_id: string;
  playlist_name: string;
  playlist_url: string;
}

/**
 * A city and where it is, to one decimal place (about 11 km): where the listener is, going by the
 * network address. The signal map draws its route there.
 */
export interface Place {
  lat: number;
  lon: number;
  city: string;
}

/** `GET /api/now`. `devices` is left out by a hosted server: then the page is not "in the house". */
export interface NowAnswer {
  updated: number;
  /** Seconds since the server last asked the stations. Large means the answer is old. */
  age: number;
  /** The server's clock. Measure song progress by this, not by the phone's. */
  now: number;
  /** In how many seconds the server will have newer cards, so that a page asks then. */
  next_look?: number;
  stations: Station[];
  devices?: Device[];
  switching?: Switching | null;
  /** Where the listener is, or `null` when it is not known or switched off. */
  listener?: Place | null;
  /** The listener's state, two letters: the public site, in the USA, alone says it (#38). */
  state?: string;
  /** The listener is known to be outside the USA (the public site alone says so). */
  abroad?: boolean;
  saved_count?: number;
  youtube?: YouTubeStatus;
}

export interface HistoryEntry {
  seen: number;
  station: string;
  started?: number;
  title?: string;
  artist?: string;
  album?: string;
  show?: string;
  duration?: number;
  kind?: 'programme' | (string & {});
}

/** `GET /api/history/<slot>`, for any slot in the lineup. */
export interface HistoryAnswer {
  slot: number;
  name: string;
  entries: HistoryEntry[];
}

export interface GuideStation {
  slot: number;
  name: string;
  /** "ok", "none" (no schedule to read), "failing"... */
  state: string;
  scraped: boolean;
  shows: Show[];
}

/** `GET /api/guide`. `ready` is false until every schedule has been tried once after a start. */
export interface GuideAnswer {
  now: number;
  ready: boolean;
  stations: GuideStation[];
}

export type PlaylistStatus = 'added' | 'pending' | 'error' | 'no_match' | (string & {});

export interface SavedSong {
  id: string;
  saved_at: number;
  station: string;
  title: string;
  artist: string;
  album: string;
  video_id: string;
  url: string;
  music_url: string;
  playlist_status: PlaylistStatus;
  playlist_item_id: string;
  error: string;
  /** The link is left out of this answer: it is too old and YouTube could not be asked. */
  link_hidden?: boolean;
}

/** `GET /api/saved`, newest first. */
export interface SavedAnswer {
  items: SavedSong[];
  youtube: YouTubeStatus;
  pending: number;
}

export interface FeedGuide {
  state: string;
  source: string;
  scraped: boolean;
  shows: number;
  good: number | null;
  error: string;
  notes: string[];
}

/** How one station's feed is doing, for the Status screen. */
export interface Feed {
  slot: number;
  name: string;
  /** "ok", "stale" (failing, the card shows the last good answer), "failing", "waiting". */
  state: 'ok' | 'stale' | 'failing' | 'waiting' | (string & {});
  /** The station's last real answer, or empty. */
  said: string;
  good: number | null;
  heard: number | null;
  failing_since: number | null;
  error: string;
  preset: boolean;
  source: string;
  scraped: boolean;
  notes: string[];
  /** Who picks the music now (onair/picking.py). Absent from a server older than it. */
  picking?: 'person' | 'talk' | 'unknown';
  guide?: FeedGuide;
}

export interface Release {
  name: string;
  date: string;
  title: string;
  commit: string;
  started: number | null;
}

export interface Updates {
  on: boolean;
  why: string;
  checked: number | null;
  result: string;
  problem: boolean;
  doing: string;
  held: string;
  refused: string;
  refused_why: string;
  back: string;
}

/** `GET /api/status`: everything the Status screen shows. */
export interface StatusAnswer {
  now: number;
  version: Release;
  /** Left out by a hosted server, which does not update itself. */
  updates?: Updates;
  feeds: Feed[];
  streamers: Device[];
  switching: Switching | null;
  youtube: {
    connected: boolean;
    auth_expired: boolean;
    playlist_name: string;
    saved: number;
    waiting: number;
  };
}

/** `GET /build.json`: what the build of this page says of itself. The release writes it beside the page. */
export interface BuildAnswer {
  commit: string;
  /** The newest version when it was built ('v250') and its day ('2026-12-30'). Builds from before #573 have neither. */
  version?: string;
  date?: string;
}

/** `GET /api/version`: which code is running. */
export interface VersionAnswer {
  commit: string;
  started: number;
  folder?: string;
  pid?: number;
  nudge?: boolean;
}

// ---- actions ----

/** `POST /api/play/<slot>`. A switch that was stopped by Stop comes back `cancelled`. */
export interface PlayResult {
  ok: boolean;
  noop?: boolean;
  already_playing?: boolean;
  cancelled?: boolean;
  /** Things that went wrong on the way, such as a streamer that would not join. The music plays. */
  warnings: string[];
}

export type SaveStatus = 'added' | 'already_saved' | 'saved_locally' | 'no_match' | (string & {});

/** `POST /api/save`. */
export interface SaveResult {
  ok: boolean;
  status: SaveStatus;
  entry?: SavedSong;
  playlist_url?: string;
  /** Saved on this machine only: YouTube Music is not connected yet. */
  needs_setup?: boolean;
  /** YouTube said no, but the song is kept. */
  warning?: string;
  message?: string;
  saved_count?: number;
}

/** `POST /api/share`. `ok` is false with `needs_setup` or `uncertain` when no link can be made. */
export interface ShareResult {
  ok: boolean;
  link?: string;
  music_link?: string;
  /** A ready-made message to send, with the link in it. */
  message?: string;
  needs_setup?: boolean;
  uncertain?: boolean;
  error?: string;
}

/** `POST /api/saved/sync`. */
export interface SyncResult {
  ok: boolean;
  synced?: number;
  failed?: number;
  no_match?: number;
  remaining?: number;
  playlist_url?: string;
  needs_setup?: boolean;
  error?: string;
}

/** `POST /api/presets/apply`: back up, then write the lineup to one streamer. */
export interface ApplyResult {
  ok: boolean;
  written: number;
  backup: string;
  presets?: Preset;
  firmware?: Firmware;
}

// ---- what the page itself keeps (not from the server) ----

/** Where sound comes out. `house` is the WiiM streamers; `phone` is this device's own speaker. */
export type Mode = 'house' | 'phone';

/**
 * Where the sound of the deck is. The mode, but for a phone that casts (#334): then it is the TV's,
 * and this device is only the remote. (`Place` is a spot on the map.)
 */
export type SoundPlace = Mode | 'tv';

/** `paused` keeps the station: Play joins the live stream again. `error` is a try that is over. */
export type PhoneStatus = 'stopped' | 'loading' | 'playing' | 'paused' | 'error';

/** What this device itself is playing (the "This phone" side). */
export interface PhoneState {
  /** The slot being played here, or null when nothing is. */
  slot: number | null;
  status: PhoneStatus;
  /** The signal is gone: the stream dropped or would not start, and did not come back at once. */
  lost?: boolean;
  /** And this station has not sounded here since it was picked: it may not reach this listener. */
  unheard?: boolean;
  /** With `error`: it had sounded, and every try to get it back failed with the device online. */
  spent?: boolean;
  /**
   * While `loading`: the sound that was playing stopped by itself, and is being got back. Nobody
   * tuned, so the deck keeps the station and its song. Not after Play, which somebody pressed.
   */
  catching?: boolean;
  /** Paused because the page came back to it (#297): it has not sounded since the page opened. */
  ready?: boolean;
}
