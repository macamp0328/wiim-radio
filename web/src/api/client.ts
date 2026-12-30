// The one place that talks to the server: same-origin, JSON, a timeout on every call, and errors
// as values (never a throw) that a feature can show in a toast.
import { beginChange } from './changing';
import type {
  ApplyResult,
  BuildAnswer,
  GuideAnswer,
  HistoryAnswer,
  NowAnswer,
  PlayResult,
  SavedAnswer,
  SaveResult,
  ShareResult,
  SleepingKey,
  StatusAnswer,
  Switching,
  SyncResult,
  VersionAnswer,
} from './types';

/** What went wrong, as a value. `message` is plain words that are safe to show on screen. */
export interface ApiError {
  /**
   * `network`: the server did not answer. `timeout`: it took too long. `busy`: a switch is
   * already underway (409; see `switching`). `setup`: YouTube Music needs setting up first (502).
   * `locked`: a hosted site wants its password (401; the Mac dashboard never says so).
   * `http`: any other refusal or failure the server explained.
   */
  kind: 'network' | 'timeout' | 'busy' | 'setup' | 'locked' | 'http';
  message: string;
  status?: number;
  /** For `busy`: the switch that is underway. */
  switching?: Switching;
  /** For `locked`: the keys to draw asleep. */
  asleep?: SleepingKey[];
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/** The slice of `fetch` the client needs, so the sample server can stand in for the real one. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface ClientOptions {
  /** Defaults to the page's own fetch. */
  fetch?: Fetch;
  /** Put in front of every address. Empty (same-origin) by default. */
  base?: string;
  /** Milliseconds a read waits. */
  readTimeout?: number;
  /** Milliseconds a write waits (a station switch can take ten seconds). */
  writeTimeout?: number;
}

export const READ_TIMEOUT = 15_000;
export const WRITE_TIMEOUT = 25_000;

const NOT_REACHABLE = 'Dashboard server not reachable';

function messageOf(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const b = body as { error?: unknown; message?: unknown };
    if (typeof b.error === 'string' && b.error) return b.error;
    if (typeof b.message === 'string' && b.message) return b.message;
  }
  return fallback;
}

export function createClient(options: ClientOptions = {}) {
  const base = options.base ?? '';
  const readTimeout = options.readTimeout ?? READ_TIMEOUT;
  const writeTimeout = options.writeTimeout ?? WRITE_TIMEOUT;
  // Called as a bare function: some `fetch`es refuse to run with another `this`.
  const doFetch: Fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  async function call<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    timeout = method === 'GET' ? readTimeout : writeTimeout,
    headers?: Record<string, string>,
  ): Promise<Result<T>> {
    const controller = new AbortController();
    let timedOut = false;
    const ended = method === 'POST' ? beginChange() : undefined;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
    try {
      const init: RequestInit = { method, signal: controller.signal, cache: 'no-store' };
      if (headers) init.headers = headers;
      if (body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = JSON.stringify(body);
      }
      const response = await doFetch(base + path, init);
      const parsed: unknown = await response.json().catch(() => undefined);
      if (response.ok) {
        // An answer that is not JSON is not an answer from the dashboard (a captive portal, a proxy).
        if (parsed === undefined) {
          return {
            ok: false,
            error: { kind: 'http', message: NOT_REACHABLE, status: response.status },
          };
        }
        return { ok: true, data: parsed as T };
      }
      const b = (parsed && typeof parsed === 'object' ? parsed : {}) as {
        busy?: boolean;
        switching?: Switching;
        needs_setup?: boolean;
        asleep?: SleepingKey[];
      };
      if (response.status === 401) {
        const message = messageOf(parsed, 'The password is needed');
        const asleep = Array.isArray(b.asleep) ? b.asleep : undefined;
        return { ok: false, error: { kind: 'locked', message, status: 401, asleep } };
      }
      if (response.status === 409 && b.busy) {
        return {
          ok: false,
          error: {
            kind: 'busy',
            message: messageOf(parsed, 'Already switching stations'),
            status: 409,
            switching: b.switching,
          },
        };
      }
      return {
        ok: false,
        error: {
          kind: b.needs_setup ? 'setup' : 'http',
          message: messageOf(parsed, 'That did not work'),
          status: response.status,
        },
      };
    } catch {
      return timedOut
        ? {
            ok: false,
            error: { kind: 'timeout', message: 'The dashboard took too long to answer' },
          }
        : { ok: false, error: { kind: 'network', message: NOT_REACHABLE } };
    } finally {
      clearTimeout(timer);
      ended?.();
    }
  }

  return {
    // ---- reads ----
    /** `listening`: what a page that is playing says, for the public site's counts (#98). */
    now: (listening?: string) =>
      call<NowAnswer>(
        'GET',
        '/api/now',
        undefined,
        readTimeout,
        listening ? { 'X-Listening': listening } : undefined,
      ),
    /** What a station played before now. Works for any slot in the lineup, not only the playing one. */
    history: (slot: number) => call<HistoryAnswer>('GET', `/api/history/${slot}`),
    guide: () => call<GuideAnswer>('GET', '/api/guide'),
    saved: () => call<SavedAnswer>('GET', '/api/saved'),
    status: () => call<StatusAnswer>('GET', '/api/status'),
    version: () => call<VersionAnswer>('GET', '/api/version'),
    build: () => call<BuildAnswer>('GET', '/build.json'),
    // ---- actions ----
    /** A hosted site only. The session is a cookie that no script can read. */
    login: (password: string) => call<{ ok: boolean }>('POST', '/api/auth/login', { password }),
    /**
     * Switch the whole house to a station. Nothing here starts playback on this phone. The name goes
     * along so that the server can refuse when its lineup has another station in that slot by now.
     */
    play: (slot: number, name: string) => call<PlayResult>('POST', `/api/play/${slot}`, { name }),
    stop: () => call<{ ok: boolean }>('POST', '/api/stop'),
    save: (song: { station: string; title: string; artist?: string; album?: string }) =>
      call<SaveResult>('POST', '/api/save', {
        station: song.station,
        title: song.title,
        artist: song.artist ?? '',
        album: song.album ?? '',
      }),
    share: (song: { station: string; title: string; artist?: string }) =>
      call<ShareResult>('POST', '/api/share', {
        station: song.station,
        title: song.title,
        artist: song.artist ?? '',
      }),
    syncSaved: () => call<SyncResult>('POST', '/api/saved/sync'),
    /** Back up, then write the lineup to one streamer. Only the Status screen's button calls this. */
    applyPresets: (ip: string) => call<ApplyResult>('POST', '/api/presets/apply', { ip }, 40_000),
  };
}

export type Client = ReturnType<typeof createClient>;
