// A pretend dashboard server, so the page can run (and be tested) with no server at all. It speaks
// the same addresses as the real one and keeps its own little state, so "play" latches a key,
// "save" fills the saved list and so on. Nothing here reaches the network or a speaker.
import type { Fetch } from './client';
import { BASE_NOW, type SampleSet, type SampleSetName, sampleSet } from './fixtures/sets';
import { SONG_POOL } from './fixtures/songs';
import { recordedVersion } from './fixtures/version';
import { songKey } from './helpers';
import { sampleListeners } from './listeners';
import type {
  Device,
  GuideAnswer,
  HistoryAnswer,
  HistoryEntry,
  NowAnswer,
  SavedAnswer,
  SavedSong,
  Station,
  StatusAnswer,
  Switching,
  YouTubeStatus,
} from './types';

/** The history a station shows in Last 10: the song on now, then earlier ones from the sample pool. */
export function sampleHistory(st: Station, now: number): HistoryAnswer {
  const entries: HistoryEntry[] = [];
  if (st.title) {
    entries.push({
      seen: now - 10,
      station: st.name,
      started: st.started ?? now - 10,
      title: st.title,
      artist: st.artist,
      ...(st.album ? { album: st.album } : {}),
      ...(st.show ? { show: st.show } : {}),
      ...(st.duration ? { duration: st.duration } : {}),
      ...(st.kind ? { kind: st.kind } : {}),
    });
  }
  let at = (st.started ?? now - 10) - 5;
  for (let i = 0; entries.length < 10 && !(st.kind === 'programme'); i++) {
    const song = SONG_POOL[(st.slot + i) % SONG_POOL.length];
    if (!song) break;
    at -= song.duration;
    entries.push({
      seen: at + song.duration + 5,
      station: st.name,
      started: at,
      title: song.title,
      artist: song.artist,
      ...(song.album ? { album: song.album } : {}),
      duration: song.duration,
    });
  }
  return { slot: st.slot, name: st.name, entries };
}

// ---- moving the recorded moment to now ----

const TIME_KEYS = new Set([
  'updated',
  'now',
  'start',
  'end',
  'seen',
  'saved_at',
  'good',
  'heard',
  'failing_since',
  'checked',
  'expires',
]);

/** Move every recorded time (in a station's own songs too) so that the sets always read "just now". */
function shift<T>(value: T, delta: number): T {
  if (Array.isArray(value)) return value.map((v) => shift(v, delta)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] =
        typeof v === 'number' && v > 1e9 && (TIME_KEYS.has(key) || key === 'started')
          ? v + delta
          : shift(v, delta);
    }
    return out as T;
  }
  return value;
}

export interface SampleServerOptions {
  /** Which sample set to start from. */
  set: SampleSetName | SampleSet;
  /** Seconds since 1970 by the local clock. Tests pass a fixed one. Default: the real clock. */
  clock?: () => number;
  /** How long a station switch lasts, in milliseconds. 0 (the default) is instant. */
  switchMs?: number;
  /** How long every answer takes, in milliseconds. 0 (the default) answers at once. */
  latencyMs?: number;
}

/** Everything a store needs to start already showing a sample set (see `OnAirSample`). */
export { sampleListeners };

export interface StoreSeed {
  now: NowAnswer;
  saved: SavedAnswer;
  guide: GuideAnswer;
  status: StatusAnswer;
  history: Record<number, HistoryAnswer>;
}

export interface SampleServer {
  /** The answers as they stand now, ready to hand to `createStore({ seed })`. */
  seed(): StoreSeed;
  /** Hand this to `createClient({ fetch })`. */
  fetch: Fetch;
  /** The state behind the answers, for a test that wants to look. */
  readonly state: SampleSet;
  /** Every request seen so far, as "METHOD path". */
  readonly calls: string[];
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });
}

export function createSampleServer(options: SampleServerOptions): SampleServer {
  const clock = options.clock ?? (() => Date.now() / 1000);
  const state: SampleSet = typeof options.set === 'string' ? sampleSet(options.set) : options.set;
  const switchMs = options.switchMs ?? 0;
  const latencyMs = options.latencyMs ?? 0;
  const startedAt = clock();
  const calls: string[] = [];
  // The switch that a Stop cancelled, so its own request can say so.
  let stopped: Switching | null = null;
  // Songs begin when the set was recorded; "started" keeps going round so the pie never runs out.
  const songs = new Map(state.now.stations.map((s) => [s.slot, s] as const));

  const delta = () => clock() - BASE_NOW;
  let switching: Switching | null = state.now.switching ?? null;
  let youtube: YouTubeStatus = state.now.youtube ?? state.saved.youtube;
  const saved: SavedSong[] = [...state.saved.items];
  const baseSaved = new Set(saved.map((s) => s.id));
  const devices: Device[] | undefined = state.now.devices
    ? structuredClone(state.now.devices)
    : undefined;

  function stations(): Station[] {
    const moved = shift(state.now.stations, delta());
    const elapsedSinceStart = clock() - startedAt;
    return moved.map((st) => {
      const original = songs.get(st.slot);
      if (original?.started && original.duration) {
        const was = BASE_NOW - original.started;
        const into =
          was >= 0 ? (was + elapsedSinceStart) % original.duration : was + elapsedSinceStart;
        return { ...st, started: clock() - into };
      }
      return st;
    });
  }

  function nowAnswer(): NowAnswer {
    const t = clock();
    const answer: NowAnswer = {
      updated: t - Math.min(state.now.age, 30),
      age: Math.min(state.now.age, 30),
      now: t,
      stations: stations(),
      saved_count: saved.length,
      youtube,
      switching: switching ? { ...switching } : null,
      listener: state.now.listener ? { ...state.now.listener } : null,
    };
    if (devices) answer.devices = shift(structuredClone(devices), delta());
    return answer;
  }

  function leader(): Device | undefined {
    return devices?.find((d) => d.leader);
  }

  function setHousePlaying(slot: number | null): void {
    const st = slot === null ? undefined : state.now.stations.find((s) => s.slot === slot);
    for (const d of devices ?? []) {
      // A follower says "stop" and "Unknown" for itself whatever the house plays.
      if (!d.ok || !d.leader) continue;
      d.state = slot === null ? 'stop' : 'play';
      d.title = st?.title ?? '';
      d.artist = st?.artist ?? '';
      d.slot = slot;
    }
  }

  function savedAnswer(): SavedAnswer {
    const items = [...saved].sort((a, b) => b.saved_at - a.saved_at);
    return {
      items: items.map((i) => (baseSaved.has(i.id) ? shift(i, delta()) : i)),
      youtube,
      pending: saved.filter((i) => i.playlist_status === 'pending' || i.playlist_status === 'error')
        .length,
    };
  }

  function statusAnswer(): StatusAnswer {
    const base = shift(state.status, delta());
    return {
      ...base,
      now: clock(),
      streamers: devices ? shift(structuredClone(devices), delta()) : [],
      switching: switching ? { ...switching } : null,
      youtube: {
        connected: youtube.connected,
        auth_expired: youtube.auth_expired,
        playlist_name: youtube.playlist_name,
        saved: saved.length,
        waiting: savedAnswer().pending,
      },
    };
  }

  function guideAnswer(): GuideAnswer {
    return { ...shift(state.guide, delta()), now: clock() };
  }

  async function post(
    path: string,
    body: Record<string, unknown>,
    signal?: AbortSignal | null,
  ): Promise<Response> {
    const play = /^\/api\/play\/(\d{1,3})$/.exec(path);
    if (play) {
      const slot = Number(play[1]);
      const st = state.now.stations.find((s) => s.slot === slot);
      if (!st) return json({ ok: false, error: 'No such station or action' }, 404);
      const lead = leader();
      if (!devices || !lead)
        return json({ ok: false, error: 'No streamer found on the network' }, 502);
      if (switching) {
        return json(
          { ok: false, busy: true, switching, error: `Switching to ${switching.name}` },
          409,
        );
      }
      if (!lead.ok) return json({ ok: false, error: `${lead.name} did not answer` }, 502);
      const mine: Switching = { slot, name: st.name, started: clock() };
      switching = mine;
      try {
        await wait(switchMs, signal);
      } finally {
        if (switching === mine) switching = null;
      }
      // A Stop that arrived meanwhile cleared `switching`: the switch is cancelled.
      if (stopped === mine) return json({ ok: true, cancelled: true, warnings: [] });
      setHousePlaying(slot);
      return json({ ok: true, noop: false, warnings: [] });
    }
    switch (path) {
      case '/api/stop': {
        if (!leader()) return json({ ok: false, error: 'No streamer found on the network' }, 502);
        if (switching) stopped = switching;
        switching = null;
        setHousePlaying(null);
        return json({ ok: true });
      }
      case '/api/save': {
        const station = String(body.station ?? '').trim();
        const title = String(body.title ?? '').trim();
        if (!station || !title)
          return json({ ok: false, error: 'Station and title are required' }, 400);
        const artist = String(body.artist ?? '').trim();
        const key = songKey(title, artist);
        const existing = saved.find((s) => songKey(s.title, s.artist) === key);
        if (existing?.playlist_status === 'added') {
          return json({
            ok: true,
            status: 'already_saved',
            entry: existing,
            needs_setup: false,
            message: `Already in "${youtube.playlist_name}"`,
            saved_count: saved.length,
          });
        }
        const connected = youtube.connected;
        const entry: SavedSong = existing ?? {
          id: `sample-${saved.length + 1}-${key.length}`,
          saved_at: clock(),
          station,
          title,
          artist,
          album: String(body.album ?? '').trim(),
          video_id: '',
          url: '',
          music_url: '',
          playlist_status: 'pending',
          playlist_item_id: '',
          error: '',
        };
        if (connected) {
          entry.playlist_status = 'added';
          entry.video_id = 'SAMPLE';
        }
        if (!existing) saved.push(entry);
        return json({
          ok: true,
          status: connected ? 'added' : 'saved_locally',
          entry,
          playlist_url: '',
          needs_setup: !connected,
          message: connected
            ? `Added to "${youtube.playlist_name}" on YouTube Music`
            : 'Saved locally. Connect YouTube Music once to add it to your playlist.',
          saved_count: saved.length,
        });
      }
      case '/api/share': {
        const station = String(body.station ?? '').trim();
        const title = String(body.title ?? '').trim();
        if (!station || !title)
          return json({ ok: false, error: 'Station and title are required' }, 400);
        if (!youtube.has_search) {
          return json({
            ok: false,
            needs_setup: true,
            error: 'Connect YouTube Music first to share direct song links',
          });
        }
        const link = `https://music.youtube.com/watch?v=SAMPLE-${encodeURIComponent(songKey(title, body.artist).replace(/\s+/g, '-'))}`;
        const artist = String(body.artist ?? '').trim();
        return json({
          ok: true,
          link,
          music_link: link,
          message: `${title}${artist ? ` by ${artist}` : ''} on ${station}: ${link}`,
          video_title: title,
          channel: artist,
        });
      }
      case '/api/saved/sync': {
        if (!youtube.connected) {
          return json({ ok: false, needs_setup: true, error: 'Connect YouTube Music first' });
        }
        let synced = 0;
        for (const s of saved) {
          if (s.playlist_status === 'pending' || s.playlist_status === 'error') {
            s.playlist_status = 'added';
            s.video_id = 'SAMPLE';
            synced++;
          }
        }
        return json({ ok: true, synced, failed: 0, no_match: 0, remaining: 0, playlist_url: '' });
      }
      case '/api/presets/apply': {
        const device = devices?.find((d) => d.ip === body.ip);
        if (!device)
          return json({ ok: false, error: 'No streamer is remembered at that address.' }, 409);
        if (!device.ok)
          return json({ ok: false, error: `${device.name} is off, or not answering.` }, 409);
        if (switching)
          return json(
            { ok: false, error: 'The house is switching station. Try again in a moment.' },
            409,
          );
        if (device.firmware?.problems.length) {
          return json(
            {
              ok: false,
              error: `${device.name}'s firmware changed. It needs a look from the Mac first.`,
            },
            409,
          );
        }
        const written = device.presets?.behind ?? 0;
        if (device.presets) device.presets = { ...device.presets, behind: 0, lines: [] };
        return json({
          ok: true,
          written,
          backup: written ? 'presets-sample.json' : '',
          presets: device.presets,
          firmware: device.firmware,
        });
      }
      case '/api/youtube/config': {
        const hasClient = Boolean(body.client_id && body.client_secret) || youtube.has_client;
        youtube = {
          ...youtube,
          has_client: hasClient,
          has_search: youtube.has_search || Boolean(body.api_key),
          playlist_name: String(body.playlist_name || youtube.playlist_name),
        };
        // No real sign-in page exists in the sample: nothing to send the person to.
        return json({ ok: true, status: youtube, authorize_url: '' });
      }
      default:
        return json({ ok: false, error: 'No such station or action' }, 404);
    }
  }

  const sampleFetch: Fetch = async (input, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(input, 'http://sample.invalid').pathname;
    calls.push(`${method} ${path}`);
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    if (method === 'GET') await wait(latencyMs, init?.signal);
    if (path === '/api/auth/login') {
      await wait(latencyMs, init?.signal);
      const { password } = JSON.parse(String(init?.body ?? '{}')) as { password?: string };
      if (password === 'wrong') return json({ ok: false, error: 'Wrong password' }, 401);
      state.locked = false;
      return json({ ok: true });
    }
    if (state.locked) {
      const asleep = state.now.stations.map(({ slot, look }) => ({
        slot,
        hue: look?.hue ?? null,
        lightness: look?.lightness ?? null,
      }));
      return json({ ok: false, error: 'The password is needed', asleep }, 401);
    }
    if (method === 'GET') {
      const past = /^\/api\/history\/(\d{1,3})$/.exec(path);
      if (path === '/api/now') return json(nowAnswer());
      if (past) {
        const st = stations().find((s) => s.slot === Number(past[1]));
        return st ? json(sampleHistory(st, clock())) : json({ ok: false }, 404);
      }
      if (path === '/api/saved') return json(savedAnswer());
      if (path === '/api/guide') return json(guideAnswer());
      if (path === '/api/status') return json(statusAnswer());
      if (path === '/api/version') return json({ ...recordedVersion, started: startedAt - 1200 });
      return json({ ok: false }, 404);
    }
    let body: Record<string, unknown> = {};
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        return json({ ok: false, error: 'Bad request' }, 400);
      }
    }
    await wait(latencyMs, init?.signal);
    return post(path, body, init?.signal);
  };

  return {
    fetch: sampleFetch,
    state,
    calls,
    seed: () => ({
      now: nowAnswer(),
      saved: savedAnswer(),
      guide: guideAnswer(),
      status: statusAnswer(),
      history: Object.fromEntries(stations().map((st) => [st.slot, sampleHistory(st, clock())])),
    }),
  };
}
