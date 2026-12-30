// The sample sets: each one is the recorded lineup with one thing changed, so a piece can be shown
// (and tested) in every state it has. Every station in every set carries its `look`.
import type {
  Device,
  Feed,
  GuideAnswer,
  NowAnswer,
  PhoneState,
  Place,
  SavedAnswer,
  SavedSong,
  Station,
  StatusAnswer,
  YouTubeStatus,
} from '../types';
import { recordedGuide } from './guide';
import { recordedNow } from './now';
import { paddingStations } from './padding';
import { recordedStatus } from './status';
import { recordedVersion } from './version';

/** The moment everything was recorded, in the server's clock. The sample server moves it to now. */
export const BASE_NOW = recordedNow.now;

export const SAMPLE_SET_NAMES = [
  'house',
  'phone',
  'stopped',
  'switching',
  'stale',
  'down',
  'mini-off',
  'no-speakers',
  'needs-look',
  'no-youtube',
  'padded',
  'hosted',
  'locked',
  'no-place',
] as const;

export type SampleSetName = (typeof SAMPLE_SET_NAMES)[number];

/** Everything the server would answer for one state of the house, plus what the page starts with. */
export interface SampleSet {
  /** In words, for the bench and the README. */
  about: string;
  now: NowAnswer;
  saved: SavedAnswer;
  status: StatusAnswer;
  guide: GuideAnswer;
  /** What this phone is playing when the page starts. */
  phone: PhoneState;
  /** Answers nothing until a password is given: any but "wrong". */
  locked?: boolean;
}

const clone = <T>(value: T): T => structuredClone(value);

/**
 * A made-up place for the listener: where the sketches draw the house (screen G), put into
 * latitude and longitude by the same scale as their station pins.
 */
export const SAMPLE_PLACE: Place = { lat: 19.8, lon: -95.8, city: 'Sampleton' };

const CONNECTED: YouTubeStatus = {
  connected: true,
  auth_expired: false,
  has_search: true,
  has_client: true,
  playlist_id: 'SAMPLEPLAYLIST',
  // Longer than "On Air", as a real one may be: no line may count on a short name.
  playlist_name: 'On Air, late evenings',
  playlist_url: '',
};

const NOT_CONNECTED: YouTubeStatus = {
  connected: false,
  auth_expired: false,
  has_search: false,
  has_client: false,
  playlist_id: '',
  playlist_name: 'On Air',
  playlist_url: '',
};

function savedSong(
  n: number,
  title: string,
  artist: string,
  station: string,
  ago: number,
  status: SavedSong['playlist_status'],
): SavedSong {
  const added = status === 'added';
  return {
    id: `sample${n}`,
    saved_at: BASE_NOW - ago,
    station,
    title,
    artist,
    album: '',
    video_id: added ? `SAMPLE${n}` : '',
    url: added ? `https://www.youtube.com/watch?v=SAMPLE${n}` : '',
    music_url: added ? `https://music.youtube.com/watch?v=SAMPLE${n}` : '',
    playlist_status: status,
    playlist_item_id: added ? `item${n}` : '',
    error: '',
  };
}

/** The public site as `hosted/api.py` answers it today: no YouTube key, and nothing saved. */
function publicSite(about: string): SampleSet {
  const youtube = { ...NOT_CONNECTED };
  const set = build({
    about,
    now: nowWith(undefined),
    youtube,
    status: (s) => {
      delete s.updates;
      s.youtube = {
        connected: false,
        auth_expired: false,
        playlist_name: '',
        saved: 0,
        waiting: 0,
      };
    },
  });
  set.saved = { items: [], youtube, pending: 0 };
  set.now.saved_count = 0;
  return set;
}

function savedFor(youtube: YouTubeStatus): SavedAnswer {
  const connected = youtube.connected;
  const items = [
    savedSong(1, 'Night Bus to Marfa', 'Dolores Vance', 'KUTX 98.9', 3600, 'pending'),
    savedSong(
      2,
      'Hold the Light',
      'The Velvet Cartographers',
      'KEXP 90.3',
      86400 * 2,
      connected ? 'added' : 'pending',
    ),
    savedSong(
      3,
      // WBGO has left the lineup (#257): a saved song outlives its station's key.
      'Gold Hour',
      'Teodoro Lim',
      'WBGO 88.3',
      86400 * 9,
      connected ? 'added' : 'pending',
    ),
  ];
  return { items, youtube, pending: items.filter((i) => i.playlist_status === 'pending').length };
}

/**
 * The house on a slot, or stopped: a leader and two followers, with the recorded presets and
 * firmware. Only the leader says what plays. A follower says "stop" and "Unknown" for itself even
 * while it plays the leader's sound (checked on the real house, 22 Dec 2026).
 */
function house(playingSlot: number | null): Device[] {
  const devices: Device[] = clone(recordedNow.devices ?? []);
  const song = recordedNow.stations.find((s) => s.slot === playingSlot);
  return devices.map((d) => {
    if (!d.leader) return { ...d, state: 'stop', title: 'Unknown', artist: 'Unknown' };
    return {
      ...d,
      state: playingSlot !== null ? 'play' : 'stop',
      slot: playingSlot,
      title: song?.title ?? '',
      artist: song?.artist ?? '',
    };
  });
}

function statusFor(now: NowAnswer, youtube: YouTubeStatus, saved: SavedAnswer): StatusAnswer {
  const status = clone(recordedStatus);
  status.now = now.now;
  status.streamers = clone(now.devices ?? []);
  status.switching = now.switching ?? null;
  status.youtube = {
    connected: youtube.connected,
    auth_expired: youtube.auth_expired,
    playlist_name: youtube.playlist_name,
    saved: saved.items.length,
    waiting: saved.pending,
  };
  return status;
}

interface Parts {
  about: string;
  now: NowAnswer;
  youtube?: YouTubeStatus;
  phone?: PhoneState;
  /** Change the status answer after it is built from the rest. */
  status?: (s: StatusAnswer) => void;
  guide?: (g: GuideAnswer) => void;
}

function build(parts: Parts): SampleSet {
  const youtube = parts.youtube ?? CONNECTED;
  const now = parts.now;
  now.youtube = youtube;
  const saved = savedFor(youtube);
  now.saved_count = saved.items.length;
  const status = statusFor(now, youtube, saved);
  parts.status?.(status);
  const guide = clone(recordedGuide);
  guide.now = now.now;
  parts.guide?.(guide);
  return {
    about: parts.about,
    now,
    saved,
    status,
    guide,
    phone: parts.phone ?? { slot: null, status: 'stopped' },
  };
}

function nowWith(
  devices: Device[] | undefined,
  switching: NowAnswer['switching'] = null,
): NowAnswer {
  const now = clone(recordedNow);
  now.listener = clone(SAMPLE_PLACE);
  if (devices) now.devices = devices;
  else delete now.devices;
  now.switching = switching;
  return now;
}

function setFeed(status: StatusAnswer, slot: number, patch: Partial<Feed>): void {
  const feed = status.feeds.find((f) => f.slot === slot);
  if (feed) Object.assign(feed, patch);
}

function stationOf(now: NowAnswer, slot: number): Station {
  const st = now.stations.find((s) => s.slot === slot);
  if (!st) throw new Error(`sample set has no station ${slot}`);
  return st;
}

/** The slot playing in the recorded house: The Current. */
const PLAYING = 7;

function paddedSet(): SampleSet {
  const set = build({
    about: 'Eighteen stations, so the tray scrolls',
    now: nowWith(house(PLAYING)),
  });
  const extra = paddingStations(BASE_NOW);
  set.now.stations.push(...extra);
  for (const st of extra) {
    set.status.feeds.push({
      slot: st.slot,
      name: st.name,
      state: 'ok',
      said: `${st.artist} / ${st.title}`,
      good: BASE_NOW - 12,
      heard: BASE_NOW - 12,
      failing_since: null,
      error: '',
      preset: false,
      source: 'Sample feed',
      picking: 'unknown',
      scraped: false,
      notes: [],
    });
    set.guide.stations.push({
      slot: st.slot,
      name: st.name,
      state: 'ok',
      scraped: false,
      shows: [
        { start: BASE_NOW - 5400, end: BASE_NOW + 5400, title: st.show ?? st.name },
        {
          start: BASE_NOW + 5400,
          end: BASE_NOW + 12600,
          title: 'The Evening Mix',
          host: 'Sam Rivera',
        },
      ],
    });
  }
  return set;
}

/** Builders, so a set is made fresh (and never shared) each time it is asked for. */
const BUILDERS: Record<SampleSetName, () => SampleSet> = {
  house: () =>
    build({
      about: 'Playing in the house: The Current on every streamer',
      now: nowWith(house(PLAYING)),
    }),

  phone: () => ({
    ...publicSite('The public site, playing KEXP on this phone'),
    phone: { slot: 3, status: 'playing' },
  }),

  stopped: () => build({ about: 'Nothing playing anywhere', now: nowWith(house(null)) }),

  switching: () =>
    build({
      about: 'A switch underway: the house is changing to WYEP',
      now: nowWith(house(PLAYING), { slot: 11, name: 'WYEP 91.3', started: BASE_NOW - 2 }),
    }),

  stale: () => {
    const now = nowWith(house(PLAYING));
    stationOf(now, 15).stale = true;
    stationOf(now, 9).stale = true;
    return build({
      about: 'Two feeds failed lately and show their last good answer',
      now,
      status: (s) => {
        for (const slot of [9, 15]) {
          setFeed(s, slot, {
            state: 'stale',
            // The last good answer is from before it began failing, never after.
            good: BASE_NOW - 162,
            heard: BASE_NOW - 162,
            failing_since: BASE_NOW - 150,
            error: 'URLError: timed out',
          });
        }
      },
    });
  },

  down: () => {
    const now = nowWith(house(PLAYING));
    // What the server sends for a feed that has not answered for long: no song, a note, no time.
    // WNCU has no schedule to say anything by; KALX's guide knows the show, so its key says that.
    const silence = (slot: number, ...also: ('on_now' | 'up_next')[]) => {
      const st = stationOf(now, slot);
      for (const key of [
        'title',
        'artist',
        'album',
        'show',
        'art',
        'art_large',
        'kind',
        'started',
        'duration',
        ...also,
      ] as const) {
        delete st[key];
      }
      st.note = 'Feed unavailable';
    };
    silence(12, 'on_now', 'up_next');
    silence(16);
    return build({
      about:
        'Two feeds are down: WNCU says "Feed unavailable", KALX, refused by Spinitron, its programme',
      now,
      status: (s) => {
        // Neither ever answered, as their stations above say: there is no last good time.
        const failing = { state: 'failing', said: '', good: null, heard: null } as const;
        setFeed(s, 12, {
          ...failing,
          failing_since: BASE_NOW - 900,
          error: 'URLError: [Errno 61] Connection refused',
        });
        setFeed(s, 16, {
          ...failing,
          failing_since: BASE_NOW - 2460,
          error:
            'Refused: spinitron.com refused us (429) 41 min ago, so it is left alone for another 39 min',
        });
      },
    });
  },

  'mini-off': () => {
    const devices = house(PLAYING);
    const mini = devices[2];
    if (!mini) throw new Error('sample house has no third streamer');
    devices[2] = {
      ip: mini.ip,
      name: mini.name,
      ok: false,
      leader: false,
      error: `${mini.name} did not answer: <urlopen error [Errno 64] Host is down>`,
    };
    return build({ about: 'One Mini is switched off at its outlet', now: nowWith(devices) });
  },

  'no-speakers': () => {
    // Every streamer is switched off at its outlet: a normal evening in this house.
    const devices: Device[] = house(null).map((d) => ({
      ip: d.ip,
      name: d.name,
      ok: false,
      leader: false,
      error: `${d.name} did not answer: <urlopen error [Errno 64] Host is down>`,
    }));
    return build({ about: 'Every streamer is switched off', now: nowWith(devices) });
  },

  'needs-look': () => {
    const devices = house(PLAYING);
    const kitchen = devices[1];
    const bedroom = devices[2];
    if (!kitchen || !bedroom) throw new Error('sample house is missing streamers');
    kitchen.presets = {
      behind: 2,
      of: 12,
      lines: [
        'Preset 3 plays KCRW Eclectic24; the lineup has KEXP 90.3 there',
        'Preset 9 is empty',
      ],
      checked: BASE_NOW - 30,
    };
    bedroom.firmware = {
      now: '4.6.000009',
      was: '4.6.000002',
      since: 'Sat 19 Dec',
      problems: ['slot 3: holds KEXP 90.3 Seattle, but not the way this code writes it'],
    };
    return build({
      about: 'One streamer has presets behind, one a changed firmware',
      now: nowWith(devices),
    });
  },

  'no-youtube': () =>
    build({
      about: 'YouTube Music is not connected: songs are saved on the Mac only',
      now: nowWith(house(PLAYING)),
      youtube: NOT_CONNECTED,
    }),

  padded: paddedSet,

  hosted: () => publicSite('A hosted server: no streamers, so it plays on this phone'),

  locked: () => ({
    ...publicSite('A hosted server that wants its password. Any opens it but the word "wrong"'),
    locked: true,
  }),

  'no-place': () => {
    const now = nowWith(house(PLAYING));
    now.listener = null;
    return build({
      about: 'Playing, with no place known for the listener: the map draws no house and no route',
      now,
    });
  },
};

/** A fresh copy of a sample set. Change it freely. */
export function sampleSet(name: SampleSetName): SampleSet {
  return BUILDERS[name]();
}

export function isSampleSetName(value: unknown): value is SampleSetName {
  return typeof value === 'string' && (SAMPLE_SET_NAMES as readonly string[]).includes(value);
}

export { recordedVersion };
