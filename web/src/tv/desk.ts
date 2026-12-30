// The TV's side of casting (#334): takes in what the phones want, has this page's own store play it,
// and tells them how it is. What each message must do is written in `../api/castMessages.ts`.
//
// The store is the ordinary one, playing on "this phone", which here is the TV: it asks for its own
// news and gets a dropped stream back by itself, so a phone that sleeps or leaves changes nothing.
import type { OnAir, Store } from '../api';
import {
  asksForTrail,
  CAST_VERSION,
  type PhoneMessage,
  readPhoneMessage,
  type TvState,
  type TvStatus,
} from '../api/castMessages';
import { SITE_NAME } from '../api/site';
import type { TvLink } from './link';

/** With no phone and no sound, the page closes itself after this long. */
export const IDLE_MS = 30 * 60_000;
/** Sooner when no phone ever said a word: whoever opened it gave up before it was there. */
export const UNUSED_MS = 5 * 60_000;
/** A station this page does not know may be new: look again this often, */
export const LOOK_MS = 3000;
/** for this long when the lineup is known, */
export const UNKNOWN_MS = 12_000;
/** and for this long when no lineup has come at all. A phone that moves here waits 45 seconds. */
export const NO_LINEUP_MS = 40_000;
/** How many phones are remembered. */
export const MOST_PHONES = 20;

/** How much of what the phones did is kept for the diary. */
export const MOST_NOTES = 60;

/** What the screen shows. */
export interface TvView {
  name: string | null;
  status: TvStatus;
  /** It has sounded since it was last asked for. */
  sounded: boolean;
  /** The station that was on and has left the lineup, until something else is asked for. */
  left: string | null;
}

export interface Desk {
  get(): TvView;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export interface DeskOptions {
  store: Store;
  link: TvLink;
  /** When this page started, in ms. */
  boot?: number;
  /** What the streams did lately. */
  trail?: () => string[];
}

const nameAt = (at: OnAir, slot: number | null): string | null =>
  at.stations.find((s) => s.slot === slot)?.name || null;

/** How this page's own speaker is, in the words of the messages. */
function speaker(at: OnAir): { name: string | null; status: TvStatus } {
  const name = nameAt(at, at.phone.slot);
  if (name === null) return { name: null, status: 'silent' };
  switch (at.phone.status) {
    case 'playing':
      return { name, status: 'playing' };
    case 'loading':
      return { name, status: at.phone.lost ? 'lost' : 'tuning' };
    case 'paused':
      return { name, status: 'paused' };
    case 'error':
      return { name, status: 'failed' };
    default:
      return { name: null, status: 'silent' };
  }
}

export function createDesk({ store, link, boot = Date.now(), trail }: DeskOptions): Desk {
  const listeners = new Set<() => void>();
  let acks: Record<string, number> = {};
  /** Every phone since the start, also those no longer in `acks`. */
  const met = new Set<string>();
  let phones = 0;

  /** Asked for, and not in the lineup this page has. */
  let seeking: { name: string; until: number } | null = null;
  let seekTimer: ReturnType<typeof setTimeout> | undefined;
  /** It never turned up, or it has no stream. */
  let unknown: string | null = null;
  let left: string | null = null;
  let sounded = false;

  let view: TvView = { name: null, status: 'silent', sounded: false, left: null };
  let state: TvState = {
    type: 'state',
    v: CAST_VERSION,
    boot,
    rev: 0,
    name: null,
    status: 'silent',
    acks: {},
    others: false,
  };
  /** For the diary: how many phones there are, and what was asked for. Never who: that is nobody's business. */
  const notes: string[] = [];
  const note = (what: string) => {
    notes.push(`${new Date().toISOString().slice(11, 23)} - ${what}`);
    if (notes.length > MOST_NOTES) notes.shift();
  };

  /** In the middle of taking up a wish: the phones hear of it once, when it is done. */
  let taking = false;

  function look(): TvView {
    if (seeking) return { name: seeking.name, status: 'tuning', sounded: false, left: null };
    if (unknown !== null) return { name: unknown, status: 'failed', sounded: false, left: null };
    const now = speaker(store.getSnapshot());
    if (now.status === 'playing') sounded = true;
    return { ...now, sounded, left };
  }

  function update(): void {
    if (taking) return;
    const before = view;
    const now = look();
    // The store took its station off by itself: that is what it does with one that left the lineup.
    if (before.name !== null && now.status === 'silent' && !now.left) {
      const { stations } = store.getSnapshot();
      if (!stations.some((s) => s.name === before.name)) now.left = left = before.name;
    }
    if (JSON.stringify(now) !== JSON.stringify(before)) {
      view = now;
      if (now.name !== before.name) link.caption(now.name ?? SITE_NAME);
      for (const l of [...listeners]) l();
    }
    const others = met.size > 1;
    const { name, status } = now;
    const same =
      state.name === name &&
      state.status === status &&
      state.others === others &&
      JSON.stringify(state.acks) === JSON.stringify(acks);
    if (!same) {
      state = { ...state, rev: state.rev + 1, name, status, others, acks };
      link.tell(state);
    }
    rest();
  }

  // ---- what a phone wants ----

  /** Play it if the lineup has it. False: it does not. */
  function tune(name: string): boolean {
    // The phone's local station (#38) is its own: this TV's connection may be somewhere else.
    if (!store.getSnapshot().stations.some((s) => s.name === name)) {
      store.getSnapshot().actions.holdLocal(name);
    }
    const { stations, actions } = store.getSnapshot();
    const station = stations.find((s) => s.name === name);
    if (!station) return false;
    if (station.url) void actions.play(station.slot);
    else {
      void actions.stop();
      unknown = name;
    }
    return true;
  }

  function stopSeeking(): void {
    clearTimeout(seekTimer);
    seeking = null;
  }

  function want(name: string | null): void {
    stopSeeking();
    unknown = left = null;
    if (name === null || name !== view.name) sounded = false;
    const { actions } = store.getSnapshot();
    if (name === null) {
      void actions.stop();
      return;
    }
    if (tune(name)) return;
    // The phone's lineup may be newer than this page's (#257), or this page has none yet.
    void actions.stop();
    const known = store.getSnapshot().stations.length > 0;
    seeking = { name, until: Date.now() + (known ? UNKNOWN_MS : NO_LINEUP_MS) };
    seekTimer = setTimeout(seekOn, LOOK_MS);
    void actions.refresh();
  }

  /** An answer has come, or it is time to look again. */
  function sought(): void {
    if (!seeking) return;
    const { name, until } = seeking;
    // Behind the lock no station has a name, and nobody here can type the password.
    const over = store.getSnapshot().locked || Date.now() >= until;
    const was = taking;
    taking = true;
    if (tune(name)) stopSeeking();
    else if (over) {
      stopSeeking();
      unknown = name;
    }
    taking = was;
  }

  function seekOn(): void {
    sought();
    if (seeking) {
      seekTimer = setTimeout(seekOn, LOOK_MS);
      void store.getSnapshot().actions.refresh();
    }
    update();
  }

  function remember(client: string, n: number): void {
    const { [client]: _, ...rest } = acks;
    // The one heard from last stands last, so the first is the one to forget.
    const kept = Object.entries(rest).slice(-(MOST_PHONES - 1));
    acks = Object.fromEntries([...kept, [client, n]]);
  }

  function take(message: PhoneMessage, from: string): void {
    const { client } = message;
    met.add(client);
    const had = acks[client];
    if (had === undefined) remember(client, 0);
    const before = state.rev;
    if (message.type === 'want' && message.n > (had ?? 0)) {
      remember(client, message.n);
      note(message.name === null ? 'asked to stop' : `asked for ${message.name}`);
      taking = true;
      want(message.name);
      taking = false;
    }
    update();
    // Every message is answered. A change has told everybody already.
    if (state.rev === before) link.tell(state, from);
  }

  // ---- closing when nobody is left ----

  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let resting = 0;

  function rest(): void {
    const quiet = ['silent', 'failed', 'paused'].includes(view.status);
    const ms = phones > 0 || !quiet ? 0 : met.size ? IDLE_MS : UNUSED_MS;
    if (ms === resting) return;
    clearTimeout(restTimer);
    resting = ms;
    if (ms) restTimer = setTimeout(() => link.close(), ms);
  }

  const unlink = link.subscribe((event) => {
    if (event.type === 'phones') {
      if (event.count !== phones) note(`phones ${event.count}`);
      phones = event.count;
      rest();
      return;
    }
    if (asksForTrail(event.message)) {
      // Each line starts with its time.
      const lines = [...(trail?.() ?? []), ...notes];
      const at = (line: string) => line.slice(0, 12);
      link.report(
        lines.sort((a, b) => at(a).localeCompare(at(b))),
        event.from,
      );
      return;
    }
    const message = readPhoneMessage(event.message);
    if (message) take(message, event.from);
  });
  // Listening to the store is also what keeps it asking for news.
  const unstore = store.subscribe(() => {
    if (taking) return;
    sought();
    update();
  });
  rest();

  return {
    get: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      stopSeeking();
      clearTimeout(restTimer);
      unlink();
      unstore();
      listeners.clear();
    },
  };
}
