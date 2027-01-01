// The one store every feature reads. It polls `/api/now` (just after the server says it has newer
// cards, else every 30 seconds, and a quick second
// look when the answer is old, so a card is soon right), pausing while the page is hidden unless
// this phone or the house plays. It measures song progress by the server's clock, owns every action, and gets a dropped stream back with a growing
// wait and an end to it. It has no React in it: `react.tsx` puts it behind `useOnAir()`.
import type { AudioEvent, PhoneAudio } from './audio';
import { behindLive, createHearing, reachesAt } from './behind';
import { type CastOptions, createCasting } from './casting';
import {
  type CastNote,
  type CastPhase,
  type CastState,
  castOff,
  type Here,
  isAway,
  isCatching,
  isRemote,
  pictureOf,
  type TvVolume,
} from './castMachine';
import type { TvStatus } from './castMessages';
import { castNews } from './castWords';
import type { ApiError, Client, Result } from './client';
import { type ComeBackOptions, createComeBack, type Last } from './comeback';
import { deviceWord } from './device';
import { isSong, leaderOf, orProgramme, songKey } from './helpers';
import { sampleListeners } from './listeners';
import {
  chooseLocal,
  LOCAL_SLOT,
  LOCAL_STATIONS,
  type LocalStation,
  localName,
  onAKey,
  withLocal,
} from './local/pick';
import { onEvenedChange, volumeFor } from './loudness';
import type { StoreSeed } from './sample';
import { buildSharePayload, copyText, nativeShare, publicShare, type SharePayload } from './share';
import { hostedBuild, siteAddress } from './site';
import type {
  ApplyResult,
  BuildAnswer,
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
  SoundPlace,
  Station,
  StatusAnswer,
  Switching,
  SyncResult,
  VersionAnswer,
  YouTubeStatus,
} from './types';

// ---- timing ----

/** Ask for `/api/now` this often while the page is visible, when the server does not say when to. */
export const REFRESH_MS = 30_000;
/** When it does (`next_look`), ask this long after, at a moment of each page's own. */
export const AFTER_LOOK_MS = [1000, 4000] as const;
/** And never sooner or later than this, whatever it says. */
export const NEXT_ASK_MS = [3000, 60_000] as const;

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
  /** Latched: playing where this page plays (a phone stream that is loading or paused counts). */
  playing: boolean;
  /**
   * This phone holds it since the page was opened and it has not sounded: its key is down, and
   * nothing on the key says it plays (#297).
   */
  ready?: boolean;
  /** Being tuned: the house is switching to it, or this phone's stream is loading. */
  tuning: boolean;
  /** On, and its sound stopped by itself and is being got back. It still counts as `playing`. */
  catchingUp: boolean;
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
  /** Play a station: on the whole house from the Mac's page, on this phone from the public site. */
  play(slot: number): Promise<void>;
  /** Stop it there. */
  stop(): Promise<void>;
  /** This phone only: fall silent and keep the station. */
  pausePhone(): void;
  /** This phone only: join the live stream of the station it holds, or of `slot`. Nothing on the Mac's page. */
  resumePhone(slot?: number): Promise<void>;
  /** This phone only: take the station off. */
  stopPhone(): void;
  /**
   * A tap on "Cast to a TV" (#334): choose one, give up a wait, or let go of it. Casting begins only
   * on the public site and never while it is locked; letting go is always possible.
   */
  castTap(): void;
  /** How loud the TV is, 0 to 1, by the listener's own hand (#395). Nothing while its volume is not known. */
  castVolume(level: number): void;
  /** Ask `/api/now` again now. */
  refresh(): Promise<void>;
  loadSaved(): Promise<void>;
  loadGuide(): Promise<void>;
  loadStatus(): Promise<void>;
  loadVersion(): Promise<void>;
  /** What the build of this page says of itself: its version and day. */
  loadBuild(): Promise<void>;
  /** The last songs of any station, not only the playing one. */
  loadHistory(slot: number): Promise<void>;
  /**
   * Put the local station of this name on the last key, in place of this page's own choice. For the
   * TV (#334), whose own connection may be somewhere else than the phone's. A name that is no local
   * station's changes nothing.
   */
  holdLocal(name: string): void;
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

/** The cast to a TV, as the deck needs it. */
export interface CastView {
  /** This page has a way to a TV: the browser can, and casting is on here. */
  there: boolean;
  phase: CastPhase;
  /** The TV's own name, once it is known. */
  tv: string | null;
  /** While the TV has the sound (`place` is `tv`): how its station is. Else null. */
  status: TvStatus | null;
  /** And which station: also one the TV could not play, or that this page does not know. */
  name: string | null;
  /** Why the last cast ended or never began, until the next tap. */
  note: CastNote | null;
  /** While the TV has the sound: how loud it is, 0 to 1. `fixed`: not for a phone to change. Null: not known. */
  volume: TvVolume;
}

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
  /** What this page plays on, by which version it is (#388): the public site `phone`, the Mac's page `house`. */
  mode: Mode;
  /** Where the sound of the deck is: the mode, or the TV this phone casts to. */
  place: SoundPlace;
  cast: CastView;
  /** Every station in the lineup, in order, with what the page knows about each. */
  stations: StationRow[];
  /** The station playing there, or null. */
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
  /** Known to be outside the USA, where no antenna picks these stations up. */
  abroad: boolean;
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
  build: Resource<BuildAnswer>;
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

export interface StoreOptions extends ComeBackOptions {
  client: Client;
  audio: PhoneAudio;
  /** Where the last station is remembered. `null` remembers nothing. Default: the device's local storage. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Ask the server by itself every 30 seconds while visible. Default true. */
  poll?: boolean;
  /** Seconds by the local clock. Default the real one. */
  clock?: () => number;
  /** The way to a TV (#334). Default: there is none, and nothing about casting happens. */
  cast?: CastOptions;
  /** Start from these answers instead of waiting for the server (the sample provider does). */
  seed?: StoreSeed;
  /** What this phone holds when the page starts. Default: nothing. */
  phone?: PhoneState;
}

export interface Store {
  subscribe(listener: () => void): () => void;
  getSnapshot(): OnAir;
  /** Stop every timer and listener. For tests and for a page that is going away. */
  destroy(): void;
}

interface State {
  now: NowAnswer | null;
  connection: Connection;
  locked: boolean;
  asleep: SleepingKey[];
  failures: number;
  skew: number;
  phone: PhoneState;
  cast: CastState;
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
  build: Resource<BuildAnswer>;
  history: Record<number, Resource<HistoryAnswer>>;
  toast: Toast | null;
  /** Your local NPR station (#38): chosen once for this page, so that no key changes under a finger. */
  local: LocalStation | null;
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

/** A cast as the page draws it. */
function castView(cast: CastState): Omit<CastView, 'there'> {
  const { phase, tv, note } = cast;
  const { name, status } = isRemote(cast) ? pictureOf(cast) : { name: null, status: null };
  return { phase, tv, status, name, note, volume: isRemote(cast) ? cast.volume : null };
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

  const seed = options.seed;
  let state: State = {
    now: seed?.now ?? null,
    connection: seed ? 'ok' : 'loading',
    locked: false,
    asleep: [],
    failures: 0,
    skew: seed ? seed.now.now - clock() : 0,
    phone: options.phone ?? { slot: null, status: 'stopped' },
    cast: castOff(''),
    local: null,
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
    build: empty(),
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

  const hearing = createHearing();
  /** How far behind live its listener is, or would be: the one place that knows it for every key. */
  const behindHere = (s: State, st: Station, mode: Mode): number | null => {
    const { slot, status } = s.phone;
    const here = mode === 'phone' && slot === st.slot;
    return behindLive(
      st,
      here && (status === 'playing' || status === 'loading') ? audio.late() : null,
    );
  };

  let hearTimer: ReturnType<typeof setTimeout> | undefined;
  /** Draw again when the next listener's song changes: nobody asks the server just then. */
  function hearNext(): void {
    clearTimeout(hearTimer);
    if (!listeners.size) return;
    const now = serverNow();
    const coming = (state.now?.stations ?? [])
      .map((st) => reachesAt(st, behindHere(state, st, snapshot.mode)))
      .filter((at): at is number => at !== null && at > now);
    if (!coming.length) return;
    // A stall may put it off: then this finds a later time and waits again.
    hearTimer = setTimeout(() => set({}), Math.max(250, (Math.min(...coming) - now) * 1000 + 50));
  }

  function derive(s: State): Omit<OnAir, 'actions'> {
    const now = s.now;
    const devices = now?.devices ?? [];
    const inHouse = Boolean(now?.devices);
    // Only the public site has a lock. Locked, there may be no answer to read `devices` from yet.
    const publicSite = s.locked || (now ? !inHouse : hostedBuild());
    const mode: Mode = publicSite ? 'phone' : 'house';
    const leader = leaderOf(devices);
    const switching = s.localSwitching ?? now?.switching ?? null;
    const leaderOn = Boolean(leader?.ok);
    const houseLive = leaderOn && leader?.state === 'play';
    const starting = leaderOn && (leader?.state === 'load' || leader?.state === 'loading');
    const phoneLive =
      s.phone.slot !== null && (s.phone.status === 'playing' || s.phone.status === 'loading');
    const tv = isRemote(s.cast) ? pictureOf(s.cast) : null;
    const place: SoundPlace = tv ? 'tv' : mode;

    const at = serverNow();
    const stations: StationRow[] = (now?.stations ?? s.asleep.map(sleeping)).map((row) => {
      const st = orProgramme(hearing(row, behindHere(s, row, mode), at));
      const switchingHere = place === 'house' && switching?.slot === st.slot;
      const phoneHere = place === 'phone' && s.phone.slot === st.slot;
      const tvHere = tv?.name === st.name;
      const phoneLoading = phoneHere && s.phone.status === 'loading';
      const tvLoading = tvHere && (tv?.status === 'tuning' || tv?.status === 'lost');
      // A hiccup is not somebody tuning (Miles, 26 Dec 2026: "Hold, then say so").
      const catchingUp =
        (phoneLoading && Boolean(s.phone.catching)) || (tvLoading && isCatching(s.cast));
      const playing =
        place === 'house'
          ? !switchingHere && houseLive && leader?.slot === st.slot
          : place === 'tv'
            ? tvHere && tv?.status !== 'failed'
            : phoneHere && s.phone.status !== 'error';
      const key = songKey(st.title, st.artist);
      const song = isSong(st);
      return {
        ...st,
        playing,
        ready: phoneHere && Boolean(s.phone.ready),
        tuning: switchingHere || ((phoneLoading || tvLoading) && !catchingUp),
        catchingUp,
        canPlay: s.locked ? false : mode === 'house' ? leaderOn && !switching : Boolean(st.url),
        listeners: st.listeners ?? sampleListeners(st.slot),
        listenersAreSample: st.listeners === undefined,
        songSaved: song && s.savedKeys.has(key),
        songSaving: song && s.savingKeys.has(key),
      };
    });
    const playing = stations.find((r) => r.playing) ?? null;
    const canStop =
      place === 'house'
        ? leaderOn && (leader?.state === 'play' || starting || Boolean(switching))
        : tv
          ? tv.status !== 'silent'
          : s.phone.slot !== null;
    const age = now?.age ?? 0;
    return {
      ready: s.connection !== 'loading',
      connection: s.connection,
      locked: s.locked,
      inHouse,
      publicSite,
      mode,
      place,
      cast: { there: options.cast !== undefined, ...castView(s.cast) },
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
      last: s.last,
      listener: now?.listener ?? null,
      abroad: now?.abroad === true,
      updated: now?.updated || null,
      age,
      refreshing: age > OLD_AFTER_S,
      toast: s.toast,
      saved: s.saved,
      guide: s.guide,
      status: s.status,
      version: s.version,
      build: s.build,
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
    hearNext();
    // A phone that casts has the listener's ear too: no other tab joins in.
    back.sounding(snapshot.phoneLive || isAway(state.cast));
    // Started, stopped or moved: say so now, not at the next round.
    if (countDue()) void refresh();
    casting?.here(hereNow());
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
    const { phone, localSwitching } = state;
    // The house is still on its way to a station: its new key waits, or none does.
    if (localSwitching) {
      const to = answer.stations.find((s) => s.name === localSwitching.name);
      patch.localSwitching = to ? { ...localSwitching, slot: to.slot } : null;
    }
    const held = was.find((s) => s.slot === phone.slot);
    if (!held) return { patch, guide };
    const to = answer.stations.find((s) => s.name === held.name);
    if (!to) {
      back.forget();
      patch.phone = { slot: null, status: 'stopped' };
      return { patch, left: held.name, guide };
    }
    if (to.slot !== phone.slot) patch.phone = { ...phone, slot: to.slot };
    return { patch, guide };
  }

  let ticking = false;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;
  /** Ask after this long, and from then on every `REFRESH_MS` until an answer says better. */
  function nextAskIn(ms: number): void {
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => {
      nextAskIn(REFRESH_MS);
      // A phone that plays is being listened to, locked or not: the lock screen must keep up. So
      // must the tab's title while the house plays (#254).
      const { status } = state.phone;
      const house = snapshot.mode === 'house' && (snapshot.houseLive || snapshot.starting);
      const tv = snapshot.place === 'tv' && snapshot.playing !== null;
      const live = status === 'playing' || status === 'loading' || house || tv;
      if (!document.hidden || live) void refresh();
    }, ms);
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
    // An answer that is no lineup, from something in between, is no answer.
    if (!result.ok || !Array.isArray(result.data?.stations)) {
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
    // A TV's local station (#38) may be another state's than this phone's: without its row here no key
    // or strip could show it, and a new lineup would take it for one that has left.
    const tvs = isRemote(state.cast) ? pictureOf(state.cast).name : null;
    const local =
      LOCAL_STATIONS.find((s) => localName(s) === tvs && !onAKey(s.call, result.data.stations)) ??
      state.local ??
      chooseLocal(result.data);
    const answer = withLocal(result.data, local);
    if (typeof answer.next_look === 'number' && Number.isFinite(answer.next_look)) {
      const [least, most] = AFTER_LOOK_MS;
      const wait = answer.next_look * 1000 + least + Math.random() * (most - least);
      if (ticking) nextAskIn(Math.min(NEXT_ASK_MS[1], Math.max(NEXT_ASK_MS[0], wait)));
    }
    const previousCount = state.savedCount;
    const moves = lineupMoves(answer);
    set({
      ...moves?.patch,
      now: answer,
      local,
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
    if (moves) stationsLeft(answer);
    catchUp(answer);
    void back.comeBack();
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

  async function fetchInto<K extends 'saved' | 'guide' | 'status' | 'version' | 'build', T>(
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
  const loadGuide = async (): Promise<void> => {
    await fetchInto('guide', client.guide);
    // A guide of another lineup than this page's: look now, which puts both right (#257).
    const here = new Map(state.now?.stations.map((s) => [s.slot, s.name]));
    const rows = state.guide.data?.stations ?? [];
    if (rows.some((row) => here.has(row.slot) && here.get(row.slot) !== row.name)) void refresh();
  };
  const loadStatus = () => fetchInto('status', client.status);
  const loadVersion = () => fetchInto('version', client.version);
  const loadBuild = () => fetchInto('build', client.build);

  function holdLocal(name: string): void {
    const station = LOCAL_STATIONS.find((s) => localName(s) === name);
    const { now } = state;
    if (!station || !now || now.devices) return;
    // All share one number: what sounds under another name is let go, or `play` would keep it.
    if (state.phone.slot === LOCAL_SLOT && nameAt(LOCAL_SLOT) !== name) dropPhone();
    const lineup = now.stations.filter((s) => s.slot !== LOCAL_SLOT);
    set({ local: station, now: withLocal({ ...now, stations: lineup }, station) });
  }

  async function loadHistory(slot: number): Promise<void> {
    const id = `history:${slot}`;
    // The local station's songs are kept nowhere: nothing to ask for.
    if (slot === LOCAL_SLOT) {
      const name = state.local ? localName(state.local) : '';
      set({
        history: { ...state.history, [slot]: loaded({ slot, name, entries: [] }, serverNow()) },
      });
      return;
    }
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
    set({ localSwitching: { slot, name: station.name }, stopping: false });
    const result = await client.play(slot, station.name);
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
    back.answered();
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

  /** The mark of a sound that stopped by itself, where there was one. It lasts until the sound is back. */
  const fellSilent = (): Pick<PhoneState, 'catching'> =>
    state.phone.status === 'playing' || state.phone.catching ? { catching: true } : {};

  function dropPhone(): void {
    settle();
    set({ phone: { slot: null, status: 'stopped' } });
    audio.stop();
  }

  function keepPhone(as: Last['as']): void {
    // On its way to the TV, a page opened again must start nothing here.
    back.keep(nameAt(state.phone.slot), as === 'on' && isAway(state.cast) ? 'paused' : as);
  }

  const nameAt = (slot: number | null): string | undefined =>
    state.now?.stations.find((s) => s.slot === slot)?.name;
  const slotOf = (name: string | null): number | undefined =>
    state.now?.stations.find((s) => s.name === name)?.slot;

  // Coming back to the last station (#297) is in `comeback.ts`.
  const back = createComeBack(options, {
    remember,
    play: (station) => sound(station),
    letGo: () => audio.stop(),
    now: () => ({
      now: state.now,
      locked: state.locked,
      mode: derive(state).mode,
      phone: state.phone,
      casting: state.cast.phase !== 'off',
    }),
    setPhone: (phone) => set({ phone }),
    setLast: (last) => set({ last }),
    settle,
    connection: () => connection,
    watchForSilence,
    lose: () => lose(),
  });

  /** The person's own Stop: the station is remembered, and stays stopped. */
  function stopPhone(): void {
    back.drop();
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
    // With no network at all, a silent station says nothing about where it may be heard. Asked now,
    // not when it is drawn: the network may be back by then.
    const refused = lost && globalThis.navigator?.onLine !== false;
    set({
      phone: {
        slot,
        status: 'error',
        ...(lost ? { lost } : {}),
        ...(refused ? (heard ? { spent: true } : { unheard: true }) : {}),
      },
    });
    audio.pause();
  }

  /** The stream dropped, stalled or would not start. Try again after a wait, for a while. */
  function lose(): void {
    const { slot, status, lost } = state.phone;
    if (slot === null || status === 'paused' || status === 'error') return;
    const catching = fellSilent();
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
    set({ phone: { slot, status: 'loading', ...(gone ? { lost: true } : {}), ...catching } });
    audio.bridge(); // now, not at the next try: a dead stream takes its player with it
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void connect();
    }, wait);
  }

  /** A station's stream on this phone's speaker, at its own volume (`loudness.ts`). */
  const sound = ({ url, loudness }: Pick<Station, 'url' | 'loudness'>): Promise<void> =>
    audio.play(url, volumeFor(loudness));

  // The switch turned while a station is in hand: heard at once, on the stream as it runs.
  const unfollow = onEvenedChange(() => {
    const held = state.now?.stations.find((s) => s.slot === state.phone.slot);
    if (held) audio.setVolume?.(volumeFor(held.loudness));
  });

  /** Join the live stream of the station this phone holds. */
  async function connect(): Promise<void> {
    const { slot } = state.phone;
    const station = state.now?.stations.find((s) => s.slot === slot);
    if (!station?.url) {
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
      await sound(station);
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
    back.drop();
    back.keep(station.name, 'on');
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
    set({
      phone: {
        slot,
        status: 'loading',
        ...(same && phone.lost ? { lost: true } : {}),
        // Still a station that has never sounded: its sheet must not turn into "Signal lost".
        ...(same && phone.unheard ? { unheard: true } : {}),
      },
    });
    await connect();
  }

  // ---- casting to a TV (#334) ----

  /** What this phone's own speaker does, for the machine. */
  function hereNow(): Here {
    const { slot, status } = state.phone;
    const name = nameAt(slot) ?? null;
    if (name === null) return { name, status: 'quiet' };
    if (status === 'playing') return { name, status: 'sounding' };
    return { name, status: status === 'loading' ? 'tuning' : 'quiet' };
  }

  /** The cast moved on: draw it, say it, and keep what a page opened later needs to know. */
  function castMoved(cast: CastState, before: CastState): void {
    set({ cast });
    const news = castNews(castView(cast), castView(before), deviceWord());
    if (news) toast(news.text, news.kind);
    if (isAway(cast)) {
      const { name } = cast.phase === 'moving' ? cast.here : pictureOf(cast);
      const was = isRemote(before) ? pictureOf(before).name : before.here.name;
      if (name !== was || !isAway(before)) {
        if (name !== null) back.keep(name, 'paused');
        else if (was !== null) back.keep(was, 'stopped');
      }
      // The TV has a station this page does not know: its lineup is newer (#257).
      if (name !== null && name !== was && state.now && slotOf(name) === undefined) {
        holdLocal(name); // the TV's local station may be another state's (#38)
        if (slotOf(name) === undefined) void refresh();
      }
    } else if (before.phase === 'moving' && state.phone.status === 'playing') {
      keepPhone('on'); // it stayed here after all
    }
  }

  /** A station that is no longer in the lineup is taken off the TV as well. */
  function stationsLeft(answer: NowAnswer): void {
    if (!casting) return;
    const name = isRemote(state.cast) ? pictureOf(state.cast).name : null;
    if (name === null || answer.stations.some((s) => s.name === name)) return;
    void casting.tell({ type: 'left', name });
    back.forget(); // after, since telling it kept the name
    toast(`${name} has left On Air`);
  }

  const casting = options.cast
    ? createCasting(options.cast, {
        remember,
        moved: castMoved,
        playHere(name) {
          const slot = slotOf(name);
          if (slot !== undefined) return playPhone(slot);
        },
        stopHere: stopPhone,
        release: dropPhone,
        hold(name) {
          const slot = slotOf(name);
          // Before the first answer, coming back finds it by what is kept.
          if (slot === undefined) return;
          back.drop();
          settle();
          audio.stop();
          set({ phone: { slot, status: 'paused', ready: true } });
        },
      })
    : null;
  if (casting) state = { ...state, cast: casting.get() };

  /** A station's key, away from the house: this phone's own, or the TV's. */
  async function playAway(slot: number): Promise<void> {
    const name = nameAt(slot);
    if (casting && name !== undefined) await casting.tell({ type: 'play', name });
    else await playPhone(slot);
  }

  function stopAway(): void {
    if (casting) void casting.tell({ type: 'stop' });
    else stopPhone();
  }

  const unlisten = audio.subscribe((event: AudioEvent) => {
    const { slot, status, lost, unheard } = state.phone;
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
      back.answered();
      keepPhone('on');
      set({ phone: { slot, status: 'playing' } });
    } else if (event === 'paused') {
      if (!swapping) hold(); // a pause nobody here asked for: a call, another app, the earphones out
    } else if (status === 'paused' || status === 'error') {
      // A held stream may die on the line. Play joins afresh, so it does not matter.
    } else if (event === 'waiting') {
      // Not the end of a swap: the old stream's trailing `pause` can still come after this.
      clearTimeout(steadyTimer);
      set({
        phone: {
          slot,
          status: 'loading',
          ...(lost ? { lost } : {}),
          ...(unheard ? { unheard } : {}),
          ...fellSilent(),
        },
      });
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
    const mine = switchSeq;
    const result = await client.stop();
    if (!result.ok) {
      set({ stopping: false });
      fail(result.error);
    }
    later(2500, () => void refresh());
    await refresh();
    // Not before the answer that says so: until then the deck still shows the station, and Stop
    // would come up lit as if nothing had been pressed. A press since then has its own say.
    if (switchSeq === mine) set({ stopping: false });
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
    play: (slot) => (derive(state).place === 'house' ? playHouse(slot) : playAway(slot)),
    stop: async () => {
      if (derive(state).place === 'house') await stopHouse();
      else stopAway();
    },
    pausePhone,
    resumePhone: async (slot) => {
      if (derive(state).place === 'house') return;
      const tv = isRemote(state.cast) ? slotOf(pictureOf(state.cast).name) : undefined;
      const to = slot ?? tv ?? state.phone.slot;
      if (to !== null) await playAway(to);
    },
    stopPhone: stopAway,
    castTap() {
      if (!casting) return;
      if (state.cast.phase === 'off' && (state.locked || !derive(state).publicSite)) return;
      void casting.tell({ type: 'tap', at: Date.now() });
    },
    castVolume(level) {
      void casting?.tell({ type: 'turn', level });
    },
    refresh,
    loadSaved,
    loadGuide,
    loadStatus,
    loadVersion,
    loadBuild,
    loadHistory,
    holdLocal,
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

  const onVisible = () => {
    if (!document.hidden) void refresh();
  };

  function start(): void {
    casting?.open();
    if (!state.now) void refresh();
    hearNext();
    globalThis.addEventListener?.('online', onOnline);
    if (!polling) return;
    ticking = true;
    nextAskIn(REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
  }

  function stopTimers(): void {
    ticking = false;
    clearTimeout(nextTimer);
    clearTimeout(hearTimer);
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
      casting?.close();
      back.close();
      unlisten();
      unfollow();
      listeners.clear();
    },
  };
}
