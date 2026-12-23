// The one store every feature reads. It polls `/api/now` (every 30 seconds, and a quick second
// look when the answer is old, so a card is soon right), pausing while the page is hidden unless
// this phone or the house plays. It measures song progress by the server's clock, remembers House
// or This phone on the device, owns every action, and gets a dropped stream back with a growing
// wait and an end to it. It has no React in it: `react.tsx` puts it behind `useOnAir()`.
import type { AudioEvent, PhoneAudio } from './audio';
import type { ApiError, Client, Result } from './client';
import { isSong, leaderOf, songKey } from './helpers';
import { sampleListeners } from './listeners';
import { takeReload } from './reload';
import type { StoreSeed } from './sample';
import { buildSharePayload, copyText, nativeShare, publicShare, type SharePayload } from './share';
import { hostedBuild, siteAddress } from './site';
import type {
  ApplyResult,
  Device,
  GuideAnswer,
  HistoryAnswer,
  Mode,
  NowAnswer,
  PhoneState,
  Place,
  SavedAnswer,
  SaveResult,
  ShareResult,
  SleepingKey,
  Station,
  StatusAnswer,
  Switching,
  SyncResult,
  VersionAnswer,
  YouTubeStatus,
} from './types';

// ---- timing ----

/** Ask for `/api/now` this often while the page is visible. */
export const REFRESH_MS = 30_000;

const pageId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
/** An answer older than this (seconds) means the page was away: ask again shortly. */
export const OLD_AFTER_S = 45;
/** How soon to ask again for the answer the server is fetching. */
export const CATCH_UP_MS = 2500;
export const CATCH_UP_TRIES = 6;
/** A page that has never had an answer asks again after these waits, then every `REFRESH_MS`. */
export const FIRST_RETRY_MS = [3000, 6000, 12_000];
/** How long a toast stays. */
export const TOAST_MS = 4000;
/** The key the device remembers House or This phone under. Renaming it forgets every phone's choice. */
export const MODE_KEY = 'mode';
/** And the last station this phone had, by name (#297): a slot can change owners. */
export const LAST_KEY = 'last';
/** A browser that refuses sound says so at once. Longer than this, and the stream is on its way. */
export const ASKING_MS = 100;
/** The name of the lock a page holds while it sounds, so that a second tab does not join in. */
export const SOUNDING_LOCK = 'onair-sounding';

// ---- This phone: getting a dropped stream back ----

/** The waits between tries at a stream that dropped. After the last one the phone gives up. */
export const RETRY_MS = [1000, 2000, 5000, 10_000, 20_000, 30_000, 60_000, 60_000];
/** A stream that has made no sound for this long is gone, whatever the browser says. */
export const STALL_MS = 15_000;
/** Longer for a station that has not made a sound yet: a slow start is not tried again. */
export const FIRST_STALL_MS = 45_000;
/** Sound for this long and the signal is good again: the next drop starts from the first wait. */
export const STEADY_MS = 20_000;

// ---- what the store shows ----

export interface Toast {
  id: number;
  message: string;
  kind: 'ok' | 'warn' | 'error';
}

/** A thing fetched on request (the Guide, the Status...): what we have, and how the last ask went. */
export interface Resource<T> {
  data: T | null;
  loading: boolean;
  /** Plain words about why the last ask failed, or null. The last good `data` is kept. */
  error: string | null;
  /** When it last arrived, by the server's clock. */
  at: number | null;
}

/** A station as the keys need it: the server's row plus what the page knows about it. */
export interface StationRow extends Station {
  /** Latched: playing in the current mode (a phone stream that is loading or paused counts). */
  playing: boolean;
  /**
   * This phone holds it since the page was opened and it has not sounded: its key is down, and
   * nothing on the key says it plays (#297).
   */
  ready?: boolean;
  /** Being tuned: the house is switching to it, or this phone's stream is loading. */
  tuning: boolean;
  /** The key may be pressed: the leader is on and no switch is underway (house), or it has a stream (phone). */
  canPlay: boolean;
  /** Listeners now. The server's own number when it sends one, else a sample (see `listenersAreSample`). */
  listeners: number;
  listenersAreSample: boolean;
  /** The song on now is already in the saved list. */
  songSaved: boolean;
  /** A save of the song on now is being sent. */
  songSaving: boolean;
}

export type Connection = 'loading' | 'ok' | 'down';

/** What came of a password: let in, wrong, too many tries (or a fault), or no answer. */
export type Unlocked = 'in' | 'wrong' | 'later' | 'offline';

export interface Actions {
  /** Hand the hosted site's password in. */
  unlock(password: string): Promise<Unlocked>;
  /** Play a station in the current mode: the whole house, or this phone. */
  play(slot: number): Promise<void>;
  /** Stop whatever the current mode is playing. */
  stop(): Promise<void>;
  /** This phone only, whatever the mode: fall silent and keep the station. */
  pausePhone(): void;
  /** This phone only: join the live stream of the station it holds, or of `slot`. */
  resumePhone(slot?: number): Promise<void>;
  /** This phone only: take the station off. */
  stopPhone(): void;
  /** Choose House or This phone. Ignored when the page is not in the house. It is remembered. */
  setMode(mode: Mode): void;
  /** Ask `/api/now` again now. */
  refresh(): Promise<void>;
  loadSaved(): Promise<void>;
  loadGuide(): Promise<void>;
  loadStatus(): Promise<void>;
  loadVersion(): Promise<void>;
  /** The last songs of any station, not only the playing one. */
  loadHistory(slot: number): Promise<void>;
  /** Save a song. Shows its own toast. Resolves to what the server said, or null if it could not be reached. */
  save(song: {
    station: string;
    title: string;
    artist?: string;
    album?: string;
  }): Promise<SaveResult | null>;
  /**
   * Share a song: makes the link, then tries the phone's share sheet, then the clipboard. Shows its
   * own toast. When nothing worked it resolves to `copy-dialog` with the text for the person to copy.
   */
  share(song: { station: string; title: string; artist?: string }): Promise<ShareDone>;
  syncSaved(): Promise<SyncResult | null>;
  /** Write the lineup to one streamer (Status's "Bring up to date"). */
  applyPresets(ip: string): Promise<Result<ApplyResult>>;
  toast(message: string, kind?: Toast['kind']): void;
  dismissToast(): void;
}

export type ShareDone =
  | { kind: 'shared' | 'cancelled' | 'copied' }
  /** Nothing could share or copy: show this text in a box to copy by hand. */
  | { kind: 'copy-dialog'; text: string }
  | { kind: 'failed'; message: string };

export interface OnAir {
  /** The first answer has arrived (or the server could not be reached). */
  ready: boolean;
  connection: Connection;
  /** The hosted site wants its password before it answers. Never true on the Mac dashboard. */
  locked: boolean;
  /** The server has streamers (`/api/now` has `devices`). A hosted server has none. Never read the address bar. */
  inHouse: boolean;
  /**
   * This is the public site: it has no house and no saved songs. Not the same as `!inHouse`, which
   * is also true before the first answer. Known from a server with no streamers, from a lock (the
   * Mac never asks for a password) and, before either, from a hosted build.
   */
  publicSite: boolean;
  /** House or This phone. Always `phone` when the page is not in the house. */
  mode: Mode;
  /** Every station in the lineup, in order, with what the page knows about each. */
  stations: StationRow[];
  /** The station playing in the current mode, or null. */
  playing: StationRow | null;
  playingSlot: number | null;
  /** A station switch underway (this page's own tap, or one the server reports). */
  switching: Switching | null;
  /** The leader is loading a stream. */
  starting: boolean;
  /** The leader streamer is on and playing. */
  houseLive: boolean;
  /** This phone is playing or loading a stream. */
  phoneLive: boolean;
  phone: PhoneState;
  /** Stop would do something. */
  canStop: boolean;
  /** A Stop is being sent. */
  stopping: boolean;
  devices: Device[];
  leader: Device | null;
  savedCount: number;
  youtube: YouTubeStatus | null;
  /** The station this page came back to stopped, by name: kept, and not playing (#297). */
  last: string | null;
  /** Where the listener is, to the city. `null` when not known: draw no house pin and no route. */
  listener: Place | null;
  /** When the server last asked the stations, by its clock; null before the first answer. */
  updated: number | null;
  /** Seconds old that answer was when it came. */
  age: number;
  /** The answer was old, so a fresh one is on its way. */
  refreshing: boolean;
  toast: Toast | null;
  saved: Resource<SavedAnswer>;
  guide: Resource<GuideAnswer>;
  status: Resource<StatusAnswer>;
  version: Resource<VersionAnswer>;
  /** What each station played before, by slot, for the slots asked for with `loadHistory`. */
  history: Readonly<Record<number, Resource<HistoryAnswer> | undefined>>;
  /** Is this song already saved? Matches by `songKey`, so spelling and "feat." do not matter. */
  isSaved(title: unknown, artist: unknown): boolean;
  /** Is a save of this song being sent? */
  isSaving(title: unknown, artist: unknown): boolean;
  /** The server's clock now: the phone's clock plus how far it differs. Measure song progress with this. */
  serverNow(): number;
  actions: Actions;
}

// ---- the store ----

export interface StoreOptions {
  client: Client;
  audio: PhoneAudio;
  /** Where the mode is remembered. `null` remembers nothing. Default: the device's local storage. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** The page loaded itself again (`useFreshPage`): it starts no sound. Default: read the note. */
  reloaded?: boolean;
  /** The other pages of this site in this browser. Default: the browser's own locks. */
  locks?: Pick<LockManager, 'request' | 'query'> | null;
  /** Ask the server by itself every 30 seconds while visible. Default true. */
  poll?: boolean;
  /** Seconds by the local clock. Default the real one. */
  clock?: () => number;
  /** Start from these answers instead of waiting for the server (the sample provider does). */
  seed?: StoreSeed;
  /** Where the page starts, when it should not be what the device remembers. */
  initial?: { mode?: Mode; phone?: PhoneState };
}

export interface Store {
  subscribe(listener: () => void): () => void;
  getSnapshot(): OnAir;
  /** Stop every timer and listener. For tests and for a page that is going away. */
  destroy(): void;
}

/**
 * What the device keeps of this phone's station. `on`: it was meant to sound, so coming back plays
 * it. `paused`: it was held without a sound, so it is held again. `stopped`: only the name is kept.
 */
interface Last {
  name: string;
  as: 'on' | 'paused' | 'stopped';
}

function readLast(text: string | null): Last | null {
  try {
    const kept = JSON.parse(text ?? '') as Partial<Last> | null;
    const { name, as } = kept ?? {};
    if (typeof name !== 'string' || !name) return null;
    return as === 'on' || as === 'paused' || as === 'stopped' ? { name, as } : null;
  } catch {
    return null; // nothing kept, or nothing we wrote
  }
}

interface State {
  now: NowAnswer | null;
  connection: Connection;
  locked: boolean;
  asleep: SleepingKey[];
  failures: number;
  skew: number;
  mode: Mode;
  phone: PhoneState;
  last: string | null;
  localSwitching: Switching | null;
  stopping: boolean;
  savedKeys: ReadonlySet<string>;
  savingKeys: ReadonlySet<string>;
  savedCount: number;
  saved: Resource<SavedAnswer>;
  guide: Resource<GuideAnswer>;
  status: Resource<StatusAnswer>;
  version: Resource<VersionAnswer>;
  history: Record<number, Resource<HistoryAnswer>>;
  toast: Toast | null;
}

const empty = <T>(): Resource<T> => ({ data: null, loading: false, error: null, at: null });
const loaded = <T>(data: T, at: number | null): Resource<T> => ({
  data,
  loading: false,
  error: null,
  at,
});

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // some browsers refuse storage (private mode, blocked cookies)
  }
}

export function createStore(options: StoreOptions): Store {
  const { client, audio } = options;
  const clock = options.clock ?? (() => Date.now() / 1000);
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const polling = options.poll ?? true;

  const remember = (key: string, value?: string): string | null => {
    try {
      if (value === undefined) return storage?.getItem(key) ?? null;
      storage?.setItem(key, value);
    } catch {
      // storage that will not answer is the same as none
    }
    return null;
  };

  // This phone is stored as "device". Keep that: phones already hold it, and would forget the choice.
  const rememberedMode = (): Mode => (remember(MODE_KEY) === 'device' ? 'phone' : 'house');

  const keep = (name: string, as: Last['as']) => remember(LAST_KEY, JSON.stringify({ name, as }));
  /** What to come back to, until it is done or the person does something first. */
  let pending = readLast(remember(LAST_KEY));
  const reloaded = options.reloaded ?? takeReload();
  const locks = options.locks === undefined ? (globalThis.navigator?.locks ?? null) : options.locks;

  const seed = options.seed;
  let state: State = {
    now: seed?.now ?? null,
    connection: seed ? 'ok' : 'loading',
    locked: false,
    asleep: [],
    failures: 0,
    skew: seed ? seed.now.now - clock() : 0,
    mode: options.initial?.mode ?? rememberedMode(),
    phone: options.initial?.phone ?? { slot: null, status: 'stopped' },
    last: null,
    localSwitching: null,
    stopping: false,
    savedKeys: new Set(seed?.saved?.items.map((i) => songKey(i.title, i.artist)) ?? []),
    savingKeys: new Set(),
    savedCount: seed?.saved?.items.length ?? seed?.now.saved_count ?? 0,
    saved: seed?.saved ? loaded(seed.saved, seed.now.now) : empty(),
    guide: seed?.guide ? loaded(seed.guide, seed.now.now) : empty(),
    status: seed?.status ? loaded(seed.status, seed.now.now) : empty(),
    version: empty(),
    history: Object.fromEntries(
      Object.entries(seed?.history ?? {}).map(([slot, h]) => [
        Number(slot),
        loaded(h, seed?.now.now ?? null),
      ]),
    ),
    toast: null,
  };

  const listeners = new Set<() => void>();
  const serverNow = () => clock() + state.skew;

  // ---- derived view ----

  /** A key with nothing on it yet. Its slot is the real one, so the page keeps the element when it wakes. */
  const sleeping = ({ slot, hue, lightness }: SleepingKey): Station => ({
    slot,
    // Only the colours are known. The rest is filler: no screen that reads it is up while locked.
    look:
      hue === null || lightness === null
        ? null
        : { hue, lightness, pulse: { kind: 'steady', period: null }, lat: 0, lon: 0, zone: 'UTC' },
    preset: false,
    name: '',
    city: '',
    tag: '',
    quality: '',
    url: '',
    logo: '',
    stale: false,
  });

  function derive(s: State): Omit<OnAir, 'actions'> {
    const now = s.now;
    const devices = now?.devices ?? [];
    const inHouse = Boolean(now?.devices);
    const mode: Mode = inHouse ? s.mode : 'phone';
    const leader = leaderOf(devices);
    const switching = s.localSwitching ?? now?.switching ?? null;
    const leaderOn = Boolean(leader?.ok);
    const houseLive = leaderOn && leader?.state === 'play';
    const starting = leaderOn && (leader?.state === 'load' || leader?.state === 'loading');
    const phoneLive =
      s.phone.slot !== null && (s.phone.status === 'playing' || s.phone.status === 'loading');

    const stations: StationRow[] = (now?.stations ?? s.asleep.map(sleeping)).map((st) => {
      const switchingHere = mode === 'house' && switching?.slot === st.slot;
      const phoneHere = mode === 'phone' && s.phone.slot === st.slot;
      const phoneLoading = phoneHere && s.phone.status === 'loading';
      const playing =
        mode === 'house'
          ? !switchingHere && houseLive && leader?.slot === st.slot
          : phoneHere && s.phone.status !== 'error';
      const key = songKey(st.title, st.artist);
      const song = isSong(st);
      return {
        ...st,
        playing,
        ready: phoneHere && Boolean(s.phone.ready),
        tuning: switchingHere || phoneLoading,
        canPlay: s.locked ? false : mode === 'house' ? leaderOn && !switching : Boolean(st.url),
        listeners: st.listeners ?? sampleListeners(st.slot),
        listenersAreSample: st.listeners === undefined,
        songSaved: song && s.savedKeys.has(key),
        songSaving: song && s.savingKeys.has(key),
      };
    });
    const playing = stations.find((r) => r.playing) ?? null;
    const canStop =
      mode === 'house'
        ? leaderOn && (leader?.state === 'play' || starting || Boolean(switching))
        : s.phone.slot !== null;
    const age = now?.age ?? 0;
    return {
      ready: s.connection !== 'loading',
      connection: s.connection,
      locked: s.locked,
      inHouse,
      // Only the public site has a lock. Locked, there may be no answer to read `devices` from yet.
      publicSite: s.locked || (now ? !inHouse : hostedBuild()),
      mode,
      stations,
      playing,
      playingSlot: playing?.slot ?? null,
      switching,
      starting,
      houseLive,
      phoneLive,
      phone: s.phone,
      canStop,
      stopping: s.stopping,
      devices,
      leader,
      savedCount: s.savedCount,
      youtube: now?.youtube ?? null,
      last: mode === 'phone' ? s.last : null,
      listener: now?.listener ?? null,
      updated: now?.updated || null,
      age,
      refreshing: age > OLD_AFTER_S,
      toast: s.toast,
      saved: s.saved,
      guide: s.guide,
      status: s.status,
      version: s.version,
      history: s.history,
      isSaved: (title, artist) => s.savedKeys.has(songKey(title, artist)),
      isSaving: (title, artist) => s.savingKeys.has(songKey(title, artist)),
      serverNow,
    };
  }

  let snapshot: OnAir;
  function set(patch: Partial<State> | ((s: State) => Partial<State>)): void {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    snapshot = { ...derive(state), actions };
    for (const l of [...listeners]) l();
    holdSound();
    // Started, stopped or moved: say so now, not at the next round.
    if (countDue()) void refresh();
  }

  // ---- being counted as a listener (#98) ----

  // The public site counts the pages that are really playing each station. A page says so on the
  // `/api/now` it asks anyway, with an id made when it starts to play, kept in memory only and
  // forgotten when it stops (hosted/listeners.py). The Mac's dashboard counts nobody.
  let counted: { id: string; slot: number } | null = null; // what the server was last told

  function countDue(): boolean {
    if (!snapshot.publicSite) return false;
    const { slot, status } = state.phone;
    if (status === 'playing') return counted?.slot !== slot;
    // While it loads nothing is said either way: a hiccup is not a stop.
    return status !== 'loading' && counted !== null;
  }

  /** What to say with this ask: `<slot>.<id>`, slot 0 once after playing, or nothing. */
  function listening(): string | undefined {
    if (!snapshot.publicSite) return undefined;
    const { slot, status } = state.phone;
    if (status === 'loading') return undefined;
    if (status === 'playing' && slot !== null) {
      counted = { id: counted?.id ?? pageId(), slot };
      return `${slot}.${counted.id}`;
    }
    const gone = counted;
    counted = null;
    return gone ? `0.${gone.id}` : undefined;
  }

  // ---- one page sounding at a time ----

  let release: (() => void) | null = null;

  /** Hold the lock while this page sounds, and let it go when it does not. */
  function holdSound(): void {
    if (!snapshot.phoneLive) {
      release?.();
      release = null;
      return;
    }
    if (release || !locks) return;
    const held = new Promise<void>((done) => {
      release = done;
    });
    locks.request(SOUNDING_LOCK, { mode: 'shared' }, () => held).catch(() => {});
  }

  async function soundingElsewhere(): Promise<boolean> {
    try {
      const found = await locks?.query();
      return Boolean(found?.held?.some((lock) => lock.name === SOUNDING_LOCK));
    } catch {
      return false;
    }
  }

  // ---- coming back to the last station (#297) ----

  let askingTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Once, on the first answer a visible page gets: take up the station this phone had. Never the
   * house's. A page whose person chose House is left alone.
   */
  async function comeBack(): Promise<void> {
    const kept = pending;
    if (!kept || !state.now || state.locked || document.hidden) return;
    pending = null;
    if (derive(state).mode !== 'phone' || state.phone.slot !== null) return;
    const station = state.now.stations.find((s) => s.name === kept.name);
    if (!station) {
      remember(LAST_KEY, ''); // it has left the lineup: nothing to say
      return;
    }
    if (kept.as === 'stopped') {
      set({ last: station.name });
      return;
    }
    if (!station.url) return;
    // Ready: held without a sound, one tap away. Nothing on the page says it plays.
    settle();
    const mine = connection;
    set({ phone: { slot: station.slot, status: 'paused', ready: true } });
    // A link that names a station opens that station's list, and starts nothing.
    const named = /^#\/?last10\/./.test(globalThis.location?.hash ?? '');
    if (kept.as !== 'on' || reloaded || named) return;
    if (await soundingElsewhere()) return;
    if (mine !== connection) return; // the person got there first
    await tryOnReturn(station.url, mine);
  }

  /**
   * Ask the browser for sound with no tap behind it. It stays "ready" while the browser makes up its
   * mind, so a refusal shows nothing: no tuning, no light, no error.
   */
  async function tryOnReturn(url: string, mine: number): Promise<void> {
    const waking = () => {
      const { slot, status } = state.phone;
      if (mine !== connection || slot === null || status !== 'paused') return;
      set({ phone: { slot, status: 'loading' } });
      watchForSilence();
    };
    try {
      const asked = audio.play(url);
      askingTimer = setTimeout(waking, ASKING_MS);
      await asked;
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      if (mine !== connection || name === 'AbortError') return;
      clearTimeout(askingTimer);
      if (name !== 'NotAllowedError') {
        waking();
        lose();
        return;
      }
      const { slot } = state.phone;
      if (slot === null) return;
      settle();
      set({ phone: { slot, status: 'paused', ready: true } });
    }
  }

  // ---- toasts ----

  let toastId = 0;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function toast(message: string, kind: Toast['kind'] = 'error'): void {
    clearTimeout(toastTimer);
    const id = ++toastId;
    set({ toast: { id, message, kind } });
    toastTimer = setTimeout(() => {
      if (state.toast?.id === id) set({ toast: null });
    }, TOAST_MS);
  }
  const fail = (e: ApiError): void => {
    if (e.kind === 'locked') void refresh();
    else toast(e.message);
  };

  // ---- the poll of /api/now ----

  let loadSeq = 0;
  let catchUps = 0;
  let catchUpTimer: ReturnType<typeof setTimeout> | undefined;
  const extraLooks = new Set<ReturnType<typeof setTimeout>>();

  /** Ask again after a while, and forget the timer when it has run. */
  function later(ms: number, then: () => void): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => {
      extraLooks.delete(t);
      then();
    }, ms);
    extraLooks.add(t);
    return t;
  }

  // The server answers at once with what it has and fetches fresh data in the background. After the
  // page has been away (phone locked, another tab) that answer is old, so ask again in a moment.
  function catchUp(answer: NowAnswer): void {
    clearTimeout(catchUpTimer);
    if (answer.switching) {
      catchUpTimer = setTimeout(() => void refresh(), CATCH_UP_MS);
      return;
    }
    if (!(answer.age > OLD_AFTER_S)) catchUps = 0;
    else if (catchUps < CATCH_UP_TRIES) {
      catchUps++;
      catchUpTimer = setTimeout(() => void refresh(), CATCH_UP_MS);
    }
  }

  /** Settles once the newest ask has, so whoever waits for it reads the state that came of it. */
  function refresh(): Promise<void> {
    const seq = loadSeq + 1;
    const asked = askNow();
    if (seq === loadSeq) newestAsk = asked; // unless asking has itself set off a newer one
    return asked;
  }

  /**
   * The lineup can change under an open page, and then a slot is another station (#257). What this
   * page holds by slot is put right by the station's name, or let go. Null when nothing moved.
   */
  function lineupMoves(
    answer: NowAnswer,
  ): { patch: Partial<State>; left?: string; guide: boolean } | null {
    const was = state.now?.stations;
    if (!was) return null;
    const names = new Map(answer.stations.map((s) => [s.slot, s.name]));
    if (was.length === names.size && was.every((s) => names.get(s.slot) === s.name)) return null;
    // An answer on its way is about the old slots: let none of them land.
    for (const id of Object.keys(askSeq)) if (id.startsWith('history:')) nextAsk(id);
    const patch: Partial<State> = { history: {} };
    const guide = state.guide.at !== null || state.guide.loading;
    if (guide) {
      nextAsk('guide');
      patch.guide = empty();
    }
    const { phone } = state;
    const held = was.find((s) => s.slot === phone.slot);
    if (!held) return { patch, guide };
    const to = answer.stations.find((s) => s.name === held.name);
    if (!to) {
      remember(LAST_KEY, '');
      patch.phone = { slot: null, status: 'stopped' };
      return { patch, left: held.name, guide };
    }
    if (to.slot !== phone.slot) patch.phone = { ...phone, slot: to.slot };
    return { patch, guide };
  }

  let newestAsk: Promise<void> = Promise.resolve();
  async function askNow(): Promise<void> {
    const seq = ++loadSeq;
    const result = await client.now(listening());
    if (seq !== loadSeq) return newestAsk; // a newer ask is on its way
    if (!result.ok && result.error.kind === 'locked') {
      // Whatever this phone plays goes on: its sound comes from the station, not from this server.
      // The keys to draw asleep come with it, so they stand in their places before the password.
      set({
        locked: true,
        asleep: result.error.asleep ?? state.asleep,
        connection: 'ok',
        failures: 0,
      });
      return;
    }
    if (!result.ok) {
      const failures = state.failures + 1;
      // One missed answer is a blip. Two in a row, or none ever, is "not reachable".
      set({ failures, connection: failures >= 2 || !state.now ? 'down' : state.connection });
      // With nothing on the page yet, do not sit out the whole 30 seconds.
      const wait = state.now || state.locked ? undefined : FIRST_RETRY_MS[failures - 1];
      if (wait !== undefined) {
        clearTimeout(catchUpTimer);
        catchUpTimer = setTimeout(() => void refresh(), wait);
      }
      return;
    }
    const answer = result.data;
    const previousCount = state.savedCount;
    const moves = lineupMoves(answer);
    set({
      ...moves?.patch,
      now: answer,
      locked: false,
      failures: 0,
      connection: 'ok',
      skew: answer.now ? answer.now - clock() : state.skew, // phone clocks drift; use the server's
      savedCount: typeof answer.saved_count === 'number' ? answer.saved_count : state.savedCount,
    });
    if (moves) {
      if (moves.left) {
        dropPhone();
        toast(`${moves.left} has left On Air`);
      }
      if (moves.guide) void loadGuide();
    }
    catchUp(answer);
    void comeBack();
    // Know which songs are saved from the start, and again whenever the count moves.
    const moved = typeof answer.saved_count === 'number' && answer.saved_count !== previousCount;
    // The public site saves nothing, so it has no list to ask for.
    if (derive(state).publicSite || state.saved.loading) return;
    if (state.saved.at === null || moved) void loadSaved();
  }

  async function unlock(password: string): Promise<Unlocked> {
    const result = await client.login(password);
    if (result.ok) {
      await refresh();
      if (!state.locked) return 'in';
      // The password was right, but the answer after it never came. A 401 sets `failures` to 0.
      return state.failures > 0 ? 'offline' : 'later';
    }
    const { kind } = result.error;
    if (kind === 'locked') return 'wrong';
    return kind === 'network' || kind === 'timeout' ? 'offline' : 'later';
  }

  // ---- things fetched on request ----

  // Each thing asked for on request keeps its own count of asks, so a slow earlier answer can
  // never land on top of a newer one (the same guard `refresh` has with `loadSeq`).
  const askSeq: Record<string, number> = {};
  const nextAsk = (id: string): number => {
    askSeq[id] = (askSeq[id] ?? 0) + 1;
    return askSeq[id];
  };

  async function fetchInto<K extends 'saved' | 'guide' | 'status' | 'version', T>(
    key: K,
    get: () => Promise<Result<T>>,
    onData?: (data: T) => Partial<State>,
  ): Promise<void> {
    const seq = nextAsk(key);
    const had = state[key] as Resource<T>;
    set({ [key]: { ...had, loading: true } } as Partial<State>);
    const result = await get();
    if (askSeq[key] !== seq) return; // a newer ask is on its way, or has landed
    const mine = state[key] as Resource<T>;
    if (result.ok) {
      set({
        [key]: loaded(result.data, serverNow()),
        ...(onData?.(result.data) ?? {}),
      } as Partial<State>);
    } else {
      set({ [key]: { ...mine, loading: false, error: result.error.message } } as Partial<State>);
      if (result.error.kind === 'locked') void refresh(); // which finds the page locked
    }
  }

  const loadSaved = () =>
    fetchInto('saved', client.saved, (data) => ({
      savedKeys: new Set(data.items.map((i) => songKey(i.title, i.artist))),
      savedCount: data.items.length,
    }));
  const loadGuide = () => fetchInto('guide', client.guide);
  const loadStatus = () => fetchInto('status', client.status);
  const loadVersion = () => fetchInto('version', client.version);

  async function loadHistory(slot: number): Promise<void> {
    const id = `history:${slot}`;
    const seq = nextAsk(id);
    const had = state.history[slot] ?? empty<HistoryAnswer>();
    set({ history: { ...state.history, [slot]: { ...had, loading: true } } });
    const result = await client.history(slot);
    if (askSeq[id] !== seq) return; // a newer ask for this station is on its way, or has landed
    const now = state.history[slot] ?? had;
    const here = state.now?.stations.find((s) => s.slot === slot)?.name;
    if (result.ok && here !== undefined && result.data.name !== here) {
      // The server's lineup is newer than this page's: these are another station's songs.
      set({ history: { ...state.history, [slot]: { ...now, loading: false } } });
      void refresh();
      return;
    }
    set({
      history: {
        ...state.history,
        [slot]: result.ok
          ? loaded(result.data, serverNow())
          : { ...now, loading: false, error: result.error.message },
      },
    });
    if (!result.ok && result.error.kind === 'locked') void refresh();
  }

  // ---- playing ----

  // After a play or a stop: look now (so the state is true when the action resolves), then again
  // shortly, then once more for the followers, which take a few seconds to join the group.
  const followUps = async (): Promise<void> => {
    later(2500, () => void refresh());
    later(9000, () => void refresh());
    await refresh();
  };

  let switchSeq = 0;

  async function playHouse(slot: number): Promise<void> {
    const sw = state.localSwitching ?? state.now?.switching;
    if (sw) return;
    const station = state.now?.stations.find((s) => s.slot === slot);
    if (!station) return;
    const seq = ++switchSeq;
    set({ localSwitching: { slot, name: station.name } });
    const result = await client.play(slot);
    // Stop (or a newer press) cancelled this switch while it was in flight: say nothing and look
    // at nothing, because Stop does its own looking.
    if (switchSeq !== seq) return;
    set({ localSwitching: null });
    if (!result.ok) {
      const e = result.error;
      if (e.kind === 'busy' && e.switching && state.now) {
        set({ now: { ...state.now, switching: e.switching } });
      }
      toast(e.message);
    } else if (!result.data.noop && result.data.warnings?.length) {
      toast(`Playing, but: ${result.data.warnings.join('; ')}`);
    }
    await followUps();
  }

  // ---- this phone ----

  // True from the moment a new stream replaces a live one until the new one plays (or fails). Setting a
  // new `src` on a playing audio element can raise `pause` for the old stream after the new one is
  // set; that is the old stream letting go, not someone pausing, so it must not pause the new one.
  let swapping = false;
  /** Each connect has its own number, so a late refusal from an old one says nothing. */
  let connection = 0;
  /** This station has made sound here: a failure now is a drop to try again, not a "no". */
  let heard = false;
  /** Tries since the sound was last steady. */
  let tries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let steadyTimer: ReturnType<typeof setTimeout> | undefined;

  /** Forget the try in hand and every wait: what follows is a fresh start. */
  function settle(): void {
    clearTimeout(retryTimer);
    clearTimeout(stallTimer);
    clearTimeout(steadyTimer);
    clearTimeout(askingTimer);
    retryTimer = stallTimer = steadyTimer = undefined;
    swapping = false;
    connection++;
    tries = 0;
  }

  function watchForSilence(): void {
    if (stallTimer !== undefined) return;
    stallTimer = setTimeout(
      () => {
        stallTimer = undefined;
        if (state.phone.status === 'loading') lose();
      },
      heard ? STALL_MS : FIRST_STALL_MS,
    );
  }

  function dropPhone(): void {
    settle();
    set({ phone: { slot: null, status: 'stopped' } });
    audio.stop();
  }

  function keepPhone(as: Last['as']): void {
    const name = state.now?.stations.find((s) => s.slot === state.phone.slot)?.name;
    if (name) keep(name, as);
  }

  /** The person's own Stop: the station is remembered, and stays stopped. */
  function stopPhone(): void {
    pending = null;
    keepPhone('stopped');
    dropPhone();
  }

  /** Silent, with the station kept: asked for, or taken by a call or another app. */
  function hold(): void {
    const { slot, status } = state.phone;
    if (slot === null || (status !== 'playing' && status !== 'loading')) return;
    settle();
    keepPhone('paused');
    set({ phone: { slot, status: 'paused' } });
  }

  function pausePhone(): void {
    hold();
    audio.pause();
  }

  /** No sound and no more tries. The stream is paused, not dropped: the lock screen keeps Play. */
  function giveUp(lost: boolean): void {
    const { slot } = state.phone;
    if (slot === null) return;
    settle();
    set({ phone: { slot, status: 'error', ...(lost ? { lost } : {}) } });
    audio.pause();
    // In This phone the player says it, with a key to try again. Anywhere else a toast must.
    if (derive(state).mode !== 'phone') toast('Could not play stream on this device');
  }

  /** The stream dropped, stalled or would not start. Try again after a wait, for a while. */
  function lose(): void {
    const { slot, status, lost } = state.phone;
    if (slot === null || status === 'paused' || status === 'error') return;
    if (retryTimer !== undefined) return; // the next try is already on its way
    clearTimeout(stallTimer);
    clearTimeout(steadyTimer);
    stallTimer = steadyTimer = undefined;
    swapping = false;
    const wait = heard ? RETRY_MS[tries] : undefined;
    if (wait === undefined) {
      giveUp(true);
      return;
    }
    tries++;
    // One hiccup is not worth a word. A second failure, or no network at all, is the signal gone.
    const gone = lost || tries > 1 || globalThis.navigator?.onLine === false;
    set({ phone: { slot, status: 'loading', ...(gone ? { lost: true } : {}) } });
    audio.bridge(); // now, not at the next try: a dead stream takes its player with it
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void connect();
    }, wait);
  }

  /** Join the live stream of the station this phone holds. */
  async function connect(): Promise<void> {
    const { slot } = state.phone;
    const url = state.now?.stations.find((s) => s.slot === slot)?.url;
    if (!url) {
      dropPhone();
      return;
    }
    const mine = ++connection;
    clearTimeout(stallTimer);
    stallTimer = undefined;
    watchForSilence();
    // A station that has played here has a player on the lock screen, and loading it again empties
    // that for a moment: a retry, the network coming back, or Play after a pause.
    if (heard) audio.bridge();
    try {
      await audio.play(url);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      if (mine !== connection || name === 'AbortError') return; // another try replaced this one
      if (name === 'NotAllowedError')
        giveUp(false); // the browser said no: only a tap can help
      else lose();
    }
  }

  async function playPhone(slot: number): Promise<void> {
    const station = state.now?.stations.find((s) => s.slot === slot);
    if (!station) return;
    pending = null;
    keep(station.name, 'on');
    const { phone } = state;
    const same = phone.slot === slot;
    // Already on it. A stream that is being got back is not: a tap tries at once.
    const coming = phone.status === 'loading' && !phone.lost && retryTimer === undefined;
    if (same && (phone.status === 'playing' || coming)) return;
    if (!station.url) {
      toast(`No stream URL available for ${station.name}`);
      return;
    }
    const live = phone.status === 'playing' || phone.status === 'loading';
    settle();
    swapping = !same && phone.slot !== null && live;
    heard = same && heard;
    set({ phone: { slot, status: 'loading', ...(same && phone.lost ? { lost: true } : {}) } });
    await connect();
  }

  const unlisten = audio.subscribe((event: AudioEvent) => {
    const { slot, status, lost } = state.phone;
    if (slot === null) return;
    if (event === 'playing') {
      // Also the browser taking the sound back by itself, after a call.
      clearTimeout(retryTimer);
      clearTimeout(stallTimer);
      clearTimeout(steadyTimer);
      retryTimer = stallTimer = undefined;
      steadyTimer = setTimeout(() => {
        tries = 0;
      }, STEADY_MS);
      swapping = false;
      heard = true;
      clearTimeout(askingTimer);
      keepPhone('on');
      set({ phone: { slot, status: 'playing' } });
    } else if (event === 'paused') {
      if (!swapping) hold(); // a pause nobody here asked for: a call, another app, the earphones out
    } else if (status === 'paused' || status === 'error') {
      // A held stream may die on the line. Play joins afresh, so it does not matter.
    } else if (event === 'waiting') {
      // Not the end of a swap: the old stream's trailing `pause` can still come after this.
      clearTimeout(steadyTimer);
      set({ phone: { slot, status: 'loading', ...(lost ? { lost } : {}) } });
      watchForSilence();
    } else lose(); // 'error', or 'ended': a live stream has no end of its own
  });

  // The network is back: do not sit out the wait.
  const onOnline = () => {
    if (!state.now && !state.locked) void refresh();
    if (state.phone.slot === null || state.phone.status !== 'loading' || !heard) return;
    clearTimeout(retryTimer);
    retryTimer = undefined;
    void connect();
  };

  async function stopHouse(): Promise<void> {
    switchSeq++;
    set((s) => ({
      localSwitching: null,
      stopping: true,
      now: s.now ? { ...s.now, switching: null } : s.now,
    }));
    const result = await client.stop();
    set({ stopping: false });
    if (!result.ok) fail(result.error);
    later(2500, () => void refresh());
    await refresh();
  }

  // ---- saving and sharing ----

  async function save(song: { station: string; title: string; artist?: string; album?: string }) {
    const key = songKey(song.title, song.artist);
    if (state.savingKeys.has(key)) return null;
    set({ savingKeys: new Set(state.savingKeys).add(key) });
    let outcome: SaveResult | null = null;
    try {
      const result = await client.save(song);
      if (result.ok && result.data.ok) {
        outcome = result.data;
        const body = result.data;
        const isNew = !state.savedKeys.has(key);
        const keys = new Set(state.savedKeys).add(key);
        let count = state.savedCount;
        if (typeof body.saved_count === 'number') count = body.saved_count;
        else if (isNew && ['added', 'saved_locally', 'no_match'].includes(body.status)) {
          count = Math.max(count + 1, keys.size);
        }
        set({ savedKeys: keys, savedCount: count });
        if (body.warning) toast(body.message || body.warning, 'warn');
        else if (body.needs_setup)
          toast(body.message || 'Saved locally. Open Saved to connect YouTube Music.', 'warn');
        else if (body.status === 'no_match')
          toast(body.message || 'Saved locally. No YouTube Music match found.', 'warn');
        else
          toast(
            body.message ||
              (body.status === 'already_saved' ? 'Already saved' : 'Saved to YouTube Music'),
            'ok',
          );
        if (state.saved.data) void loadSaved();
      } else if (result.ok) {
        toast('Could not save this song');
      } else {
        fail(result.error);
      }
    } finally {
      const next = new Set(state.savingKeys);
      next.delete(key);
      set({ savingKeys: next });
    }
    return outcome;
  }

  /** The phone's share sheet if the browser has one, else the clipboard, else a box to copy from. */
  async function handOver(payload: SharePayload, text: string): Promise<ShareDone> {
    const shared = await nativeShare(payload);
    if (shared === 'shared' || shared === 'cancelled') return { kind: shared };
    if (await copyText(text)) {
      toast('Link copied to clipboard', 'ok');
      return { kind: 'copied' };
    }
    return { kind: 'copy-dialog', text };
  }

  /**
   * Share on the public site, which never ends in an error: with no song link to be had, the words
   * and the site's own address are shared all the same.
   */
  async function sharePublic(song: {
    station: string;
    title: string;
    artist?: string;
  }): Promise<ShareDone> {
    let link = '';
    // With no YouTube key there is no link to ask for. Not asking also keeps the tap fresh: a
    // browser opens its share sheet only right after one.
    if (state.now?.youtube?.has_search !== false) {
      const result = await client.share(song);
      if (!result.ok) {
        if (result.error.kind === 'locked') void refresh(); // which finds the page locked
      } else if (result.data.ok) {
        link = result.data.link || result.data.music_link || '';
      }
    }
    const { payload, text } = publicShare(song, siteAddress(), link);
    return handOver(payload, text);
  }

  async function share(song: {
    station: string;
    title: string;
    artist?: string;
  }): Promise<ShareDone> {
    if (derive(state).publicSite) return sharePublic(song);
    const result = await client.share(song);
    if (!result.ok) {
      fail(result.error);
      return { kind: 'failed', message: result.error.message };
    }
    const body: ShareResult = result.data;
    if (!body.ok) {
      const message = body.error || 'Could not share this song';
      toast(message);
      return { kind: 'failed', message };
    }
    const link = body.link || body.music_link || '';
    const text = body.message || link;
    if (!text) {
      toast('No share link returned');
      return { kind: 'failed', message: 'No share link returned' };
    }
    return handOver(
      buildSharePayload(song.title, song.artist ?? '', body.message || '', link),
      text,
    );
  }

  async function syncSaved(): Promise<SyncResult | null> {
    const result = await client.syncSaved();
    if (!result.ok) {
      fail(result.error);
      return null;
    }
    const body = result.data;
    if (!body.ok) {
      toast(body.error || 'Sync did not work');
      return body;
    }
    const synced = Number(body.synced || 0);
    const rest = Number(body.remaining || 0);
    const message =
      synced > 0
        ? `Synced ${synced} ${synced === 1 ? 'song' : 'songs'}${rest > 0 ? ` (${rest} remaining)` : ''}`
        : rest > 0
          ? `Nothing new synced (${rest} remaining)`
          : 'Everything is synced';
    toast(message, synced > 0 || rest === 0 ? 'ok' : 'warn');
    void loadSaved();
    return body;
  }

  async function applyPresets(ip: string): Promise<Result<ApplyResult>> {
    const result = await client.applyPresets(ip);
    void loadStatus();
    void refresh();
    return result;
  }

  // ---- actions ----

  const actions: Actions = {
    unlock,
    play: (slot) => (derive(state).mode === 'house' ? playHouse(slot) : playPhone(slot)),
    stop: async () => {
      if (derive(state).mode === 'house') await stopHouse();
      else stopPhone();
    },
    pausePhone,
    resumePhone: async (slot) => {
      const to = slot ?? state.phone.slot;
      if (to !== null) await playPhone(to);
    },
    stopPhone,
    setMode(mode) {
      if (!state.now?.devices) return; // a hosted page has only This phone
      if (mode !== 'house' && mode !== 'phone') return;
      remember(MODE_KEY, mode === 'phone' ? 'device' : 'house');
      set({ mode });
    },
    refresh,
    loadSaved,
    loadGuide,
    loadStatus,
    loadVersion,
    loadHistory,
    save,
    share,
    syncSaved,
    applyPresets,
    toast,
    dismissToast: () => {
      clearTimeout(toastTimer);
      set({ toast: null });
    },
  };

  snapshot = { ...derive(state), actions };

  // ---- starting and stopping the timers ----

  let interval: ReturnType<typeof setInterval> | undefined;
  const onVisible = () => {
    if (!document.hidden) void refresh();
  };

  function start(): void {
    if (!state.now) void refresh();
    globalThis.addEventListener?.('online', onOnline);
    if (!polling) return;
    interval = setInterval(() => {
      // A phone that plays is being listened to, locked or not: the lock screen must keep up. So
      // must the tab's title while the house plays (#254).
      const { status } = state.phone;
      const house = snapshot.mode === 'house' && (snapshot.houseLive || snapshot.starting);
      if (!document.hidden || status === 'playing' || status === 'loading' || house) void refresh();
    }, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
  }

  function stopTimers(): void {
    clearInterval(interval);
    clearTimeout(catchUpTimer);
    clearTimeout(toastTimer);
    for (const t of extraLooks) clearTimeout(t);
    extraLooks.clear();
    document.removeEventListener('visibilitychange', onVisible);
    globalThis.removeEventListener?.('online', onOnline);
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stopTimers();
      };
    },
    getSnapshot: () => snapshot,
    destroy() {
      stopTimers();
      settle();
      unlisten();
      listeners.clear();
    },
  };
}
