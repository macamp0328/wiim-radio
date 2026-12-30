// The phone's side of casting to a TV (#334), as one pure function: a state and an event in, the next
// state and what to do about it out. It has no clock, no Google and no speaker: `casting.ts` runs its
// timers and does its effects.
//
// Four rules it follows:
//   1. Sound comes from one place. The only overlap is the moment of moving to the TV.
//   2. Nothing sounds that nobody asked for: when a cast ends, the phone holds the station, silent.
//      (Moving that fails is different: the phone never stopped.)
//   3. The TV is the truth, and a tap answers at once.
//   4. Every state has a way out, and every wait has an end.
//
//   off -> opening -> connecting -> moving -> on <-> reconnecting      and from each of them, off
//
// Until the TV has said its first word (off, opening, connecting) the phone is simply the radio.
import {
  CAST_VERSION,
  OLDEST_TV,
  type PhoneMessage,
  type TvState,
  type TvStatus,
} from './castMessages';

// ---- the waits, in ms ----

/** For Google's script to load. */
export const SCRIPT_MS = 10_000;
/** For a choice in Chrome's own list. It closes itself by a tap, so this is only for one that hangs. */
export const LIST_MS = 120_000;
/** For the TV's first word. */
export const FIRST_WORD_MS = 20_000;
/** For the TV to sound, while the phone still does. */
export const MOVE_MS = 45_000;
/** For a tap, or a question, to be answered. */
export const ANSWER_MS = 5000;
/** The same on waking, with the last picture still up. */
export const WAKE_MS = 3000;
/** For a TV that has gone quiet to be found again. */
/** Android can take its time to give a page its line back after the browser was in the background. */
export const FIND_MS = 30_000;
/** While looking, it is asked for again this often. */
export const FIND_AGAIN_MS = 3000;
/** With nothing under way, ask how the TV is after this long: its last word may have been lost. */
export const BEAT_MS = 15_000;
/** Say a thing again this often until it is answered. */
export const REPEAT_MS = 1000;
/** A second tap on the row within this is the same tap. */
export const DOUBLE_TAP_MS = 500;

// ---- the state ----

export type TvVolume = number | 'fixed' | null;

export type CastPhase = 'off' | 'opening' | 'connecting' | 'moving' | 'on' | 'reconnecting';

/** Why it is off, or null when there is nothing to say. */
export type CastNote =
  /** The browser wants a fresh tap to open its list. */
  | { kind: 'tap-again' }
  /** Google's script is blocked, or did not load. */
  | { kind: 'no-script' }
  /** The TV never said a word. */
  | { kind: 'no-answer'; tv: string | null }
  /** Moving to it failed, and the phone plays on. */
  | { kind: 'could-not-play'; tv: string | null; station: string }
  /** Ended from the TV, from Chrome, by another app or by the power. */
  | { kind: 'stopped'; tv: string | null }
  /** It could not be found again, and may still be playing. */
  | { kind: 'unreachable'; tv: string | null }
  /** Its page is older than this phone's messages: cast again. */
  | { kind: 'old-tv'; tv: string | null }
  /** This device was casting when its page was closed. */
  | { kind: 'last'; tv: string };

export interface Picture {
  name: string | null;
  status: TvStatus;
}

/** A wish the TV has not confirmed. */
export interface Wish {
  n: number;
  name: string | null;
}

/** What this phone's own speaker does. `tuning` is a stream on its way, or being got back. */
export interface Here {
  name: string | null;
  status: 'quiet' | 'tuning' | 'sounding';
}

export type WaitKind = 'script' | 'list' | 'word' | 'move' | 'answer' | 'beat' | 'find';

export interface CastState {
  phase: CastPhase;
  /** This phone, to the TV. */
  client: string;
  /** Which try this is. It goes up when one ends, so that whatever comes late from it is known. */
  attempt: number;
  tv: string | null;
  /** Google's own id of the session, to find it again by. */
  session: string | null;
  /** The TV can be spoken to. */
  linked: boolean;
  /** The TV's last word: which of its pages said it, and how far that had come. */
  boot: number;
  rev: number;
  /** What it showed. */
  picture: Picture;
  /**
   * The station it shows was playing, and the TV is getting its sound back. The TV's own word is only
   * "tuning" or "lost", so that a TV with an older page is understood too: this is what came before.
   */
  catching: boolean;
  /** Has another phone taken part? Null: not known. */
  others: boolean | null;
  /** The number of this phone's last wish, and of the last the TV took up. */
  n: number;
  acked: number;
  wish: Wish | null;
  /** The TV has been asked how it is, and has not said. */
  asking: boolean;
  here: Here;
  /** Nobody is looking at the page: nothing is given up for lack of an answer. */
  asleep: boolean;
  /** The one wait there is. A new `id` is a new wait. */
  wait: { id: number; kind: WaitKind; ms: number } | null;
  waits: number;
  note: CastNote | null;
  tappedAt: number;
  /**
   * How loud the TV is, 0 to 1, by its own word: this page never chooses one. Null while it is not known, and
   * `fixed` where it cannot be changed from here (its own remote or a stereo does that).
   */
  volume: TvVolume;
}

export function castOff(client: string, more: Partial<CastState> = {}): CastState {
  return {
    phase: 'off',
    client,
    attempt: 1,
    tv: null,
    session: null,
    linked: false,
    boot: 0,
    rev: -1,
    picture: { name: null, status: 'silent' },
    catching: false,
    others: null,
    n: 0,
    acked: 0,
    wish: null,
    asking: false,
    here: { name: null, status: 'quiet' },
    asleep: false,
    wait: null,
    waits: 0,
    note: null,
    tappedAt: Number.NEGATIVE_INFINITY,
    volume: null,
    ...more,
  };
}

// ---- what happens to it ----

/** What Google's side of it reports. Each says which try it belongs to. */
export type SenderEvent =
  /** The script is there, and Chrome's list opens. */
  | { type: 'listing'; attempt: number }
  | { type: 'needs-tap'; attempt: number }
  /** Blocked, or this browser cannot cast. */
  | { type: 'no-script'; attempt: number }
  /** The list was closed without a choice. */
  | { type: 'closed'; attempt: number }
  /** A TV was chosen. It is not promised: `connected` may come without it. */
  | { type: 'chosen'; attempt: number; tv: string | null }
  | { type: 'connected'; attempt: number; tv: string | null; session: string }
  | { type: 'failed'; attempt: number }
  | { type: 'said'; attempt: number; state: TvState }
  /** How loud the TV is now, whoever turned it. */
  | { type: 'volume'; attempt: number; level: TvVolume }
  /** The line is gone, and the TV may well play on. */
  | { type: 'lost'; attempt: number }
  /** The session is over. */
  | { type: 'ended'; attempt: number };

export type CastEvent =
  | SenderEvent
  /** The row in More. `at` in ms. */
  | { type: 'tap'; at: number }
  /** A station's key. */
  | { type: 'play'; name: string }
  | { type: 'stop' }
  /** The TV's volume, by the listener's own hand. */
  | { type: 'turn'; level: number }
  | { type: 'here'; here: Here }
  /** The page was loaded again in the middle of a cast. */
  | { type: 'resume'; mark: CastMark }
  /** A station has left the lineup. */
  | { type: 'left'; name: string }
  | { type: 'sleep' }
  | { type: 'wake' }
  | { type: 'timeout'; id: number };

/** What this tab keeps, to find the TV again after a reload. */
export interface CastMark {
  client: string;
  session: string;
  tv: string | null;
  n: number;
  picture: Picture;
}

export type CastEffect =
  | { do: 'choose'; attempt: number }
  | { do: 'rejoin'; attempt: number; session: string | null }
  /** Let go of the TV. `close` ends what it plays as well. */
  | { do: 'leave'; attempt: number; close: boolean }
  | { do: 'turn'; level: number }
  /** Say it once, before leaving. */
  | { do: 'send'; message: PhoneMessage }
  /** The phone is the radio: play it here, or stop here. */
  | { do: 'play-here'; name: string }
  | { do: 'stop-here' }
  /** The phone lets go of its own stream completely. */
  | { do: 'release' }
  /** The phone holds this station with Play, and is silent. */
  | { do: 'hold'; name: string };

export interface CastStep {
  state: CastState;
  effects: CastEffect[];
}

// ---- reading it ----

/** The TV has the sound: the deck shows the TV, and the phone is silent. */
export const isRemote = (s: CastState): boolean => s.phase === 'on' || s.phase === 'reconnecting';

/** Whatever happens to this page now, it must not start a sound by itself. */
export const isAway = (s: CastState): boolean => isRemote(s) || s.phase === 'moving';

/** What the deck shows of the TV: a tap at once, and else what the TV confirms. */
export function pictureOf(s: CastState): Picture {
  if (!s.wish) return s.picture;
  return s.wish.name === null
    ? { name: null, status: 'silent' }
    : { name: s.wish.name, status: 'tuning' };
}

/** The TV is getting back a sound that stopped by itself. A tap since then is somebody tuning. */
export const isCatching = (s: CastState): boolean => s.catching && !s.wish;

/** What to say to the TV now, and to say again until something else is due. */
export function outgoing(s: CastState): { message: PhoneMessage; every: number } | null {
  if (!s.linked || s.phase === 'off' || s.phase === 'opening') return null;
  const { client } = s;
  if (s.wish) {
    return { message: { type: 'want', v: CAST_VERSION, client, ...s.wish }, every: REPEAT_MS };
  }
  const settled =
    s.phase === 'on' && !s.asking && s.picture.status !== 'tuning' && s.picture.status !== 'lost';
  return {
    message: { type: 'hello', v: CAST_VERSION, client },
    every: settled ? BEAT_MS : REPEAT_MS,
  };
}

/** What to keep for a reload in this tab, or null when there is no cast to come back to. */
export function markOf(s: CastState): CastMark | null {
  if (!isAway(s) || !s.session) return null;
  const { client, session, tv, n } = s;
  return { client, session, tv, n, picture: pictureOf(s) };
}

// ---- the steps ----

const only = (state: CastState, ...effects: CastEffect[]): CastStep => ({ state, effects });

function waitFor(s: CastState, kind: WaitKind | null, ms = 0): CastState {
  if (kind === null) return { ...s, wait: null };
  const id = s.waits + 1;
  return { ...s, waits: id, wait: { id, kind, ms } };
}

const isSilent = (p: Picture): boolean => p.status === 'silent';
/** The TV makes a sound for somebody, or is about to. */
const isBusy = (p: Picture): boolean =>
  p.status === 'playing' || p.status === 'tuning' || p.status === 'lost';

/** Over. The try's number goes up, so that nothing late from it counts. */
function end(s: CastState, note: CastNote | null, ...effects: CastEffect[]): CastStep {
  const { client, attempt, n, here, asleep, waits, tappedAt } = s;
  return only(
    castOff(client, { attempt: attempt + 1, n, here, asleep, waits, tappedAt, note }),
    ...effects,
  );
}

/**
 * Leave the TV, closing it only when it is known to be this phone's alone. A TV that has not spoken
 * may be playing for someone, and one that nobody uses closes by itself.
 */
const leave = (s: Pick<CastState, 'attempt' | 'others'>): CastEffect => ({
  do: 'leave',
  attempt: s.attempt,
  close: s.others === false,
});

/** The station that was on stays with the phone, silent, with Play. */
function holding(s: CastState): CastEffect[] {
  const { name } = pictureOf(s);
  return name === null ? [] : [{ do: 'hold', name }];
}

/** Moving did not come off: the phone, which never stopped, plays on. */
function stayHere(s: CastState, note: CastNote | null): CastStep {
  const effects: CastEffect[] = [leave(s)];
  // The TV is left running for the others: it must not start this station beside the phone.
  if (s.others !== false) {
    effects.unshift({
      do: 'send',
      message: { type: 'want', v: CAST_VERSION, client: s.client, n: s.n + 1, name: null },
    });
  }
  // With no line to it, nobody can say what it does now: it may be playing.
  const known: CastNote | null = s.linked ? note : { kind: 'unreachable', tv: s.tv };
  return end({ ...s, n: s.n + 1 }, known, ...effects);
}

/** The right wait for "on": for an answer while one is due, else until the next look. */
function settle(s: CastState, afresh = true): CastState {
  if (s.asleep) return waitFor(s, null);
  if (!s.wish && !s.asking) return waitFor(s, 'beat', BEAT_MS);
  // A tap on top of an unanswered one does not put the end off.
  return !afresh && s.wait?.kind === 'answer' ? s : waitFor(s, 'answer', ANSWER_MS);
}

const wished = (s: CastState, name: string | null): CastState => ({
  ...s,
  n: s.n + 1,
  wish: { n: s.n + 1, name },
});

/** The TV has the sound from here on. */
function takeOver(s: CastState, ...effects: CastEffect[]): CastStep {
  return only(settle({ ...s, phase: 'on', asking: false }), ...effects);
}

const RELEASE: CastEffect = { do: 'release' };

function search(s: CastState): CastStep {
  const next = { ...s, phase: 'reconnecting' as const, asking: false, linked: false };
  return only(s.asleep ? waitFor(next, null) : waitFor(next, 'find', FIND_MS), {
    do: 'rejoin',
    attempt: s.attempt,
    session: s.session,
  });
}

/** Take in the TV's word, or null when it is a late one. */
function hear(s: CastState, said: TvState): CastState | null {
  if (said.boot < s.boot) return null;
  if (said.boot === s.boot && said.rev < s.rev) return null;
  const acked = said.acks[s.client] ?? 0;
  return {
    ...s,
    boot: said.boot,
    rev: said.rev,
    picture: { name: said.name, status: said.status },
    catching:
      (said.status === 'tuning' || said.status === 'lost') &&
      !s.wish &&
      said.name === s.picture.name &&
      (s.picture.status === 'playing' || s.catching),
    others: said.others || Object.keys(said.acks).some((client) => client !== s.client),
    acked,
    n: Math.max(s.n, acked),
    wish: s.wish && acked >= s.wish.n ? null : s.wish,
    asking: false,
    linked: true,
  };
}

function said(s: CastState, state: TvState): CastStep {
  if (s.phase === 'off') return only(s);
  const now = hear(s, state);
  if (!now) return only(s);
  if (state.v < OLDEST_TV) {
    const note: CastNote = { kind: 'old-tv', tv: s.tv };
    if (s.phase === 'moving') return stayHere(now, note);
    return end(now, note, leave(now), ...(isRemote(s) ? holding(s) : []));
  }
  switch (s.phase) {
    case 'opening':
    case 'connecting': {
      // Somebody's music is taken up as it is, and never overridden.
      if (isBusy(now.picture)) return takeOver(now, RELEASE);
      const { name, status } = s.here;
      if (name === null || status === 'quiet') return takeOver(now);
      const asked = wished(now, name);
      // A phone that has not sounded yet has nothing to keep up meanwhile.
      if (status === 'tuning') return takeOver(asked, RELEASE);
      return only(waitFor({ ...asked, phase: 'moving' }, 'move', MOVE_MS));
    }
    case 'moving': {
      const { name, status } = now.picture;
      if (now.wish) {
        // Not taken up yet. If somebody else's station is on by now, theirs it is.
        return isBusy(now.picture) ? takeOver({ ...now, wish: null }, RELEASE) : only(now);
      }
      // The TV's page started afresh and knows of nothing: ask again.
      if (now.boot > s.boot && isSilent(now.picture)) return only(wished(now, s.here.name));
      const mine = name === s.here.name;
      if (mine && status === 'failed') {
        return stayHere(now, { kind: 'could-not-play', tv: s.tv, station: name ?? '' });
      }
      if (mine && (status === 'tuning' || status === 'lost')) return only(now);
      return takeOver(now, RELEASE);
    }
    case 'on':
      // The end of the wait for a tap moves only when the TV has taken something up.
      if (now.wish && now.acked <= s.acked && s.wait) return only(now);
      return only(settle(now));
    case 'reconnecting':
      // Found, but the tap it was found for has still to get there.
      return now.wish ? only(now) : takeOver(now);
  }
}

function tap(s: CastState, at: number): CastStep {
  if (at - s.tappedAt < DOUBLE_TAP_MS) return only(s);
  const now = { ...s, tappedAt: at };
  switch (s.phase) {
    case 'off':
      return only(waitFor({ ...now, phase: 'opening', note: null }, 'script', SCRIPT_MS), {
        do: 'choose',
        attempt: s.attempt,
      });
    case 'opening':
      return only(s);
    case 'connecting':
      return end(now, null, leave(s));
    case 'moving':
      return stayHere(now, null);
    case 'on':
    case 'reconnecting':
      return end(now, null, leave(s), ...holding(s));
  }
}

/** A station's key, or Stop (null). */
function want(s: CastState, name: string | null): CastStep {
  switch (s.phase) {
    case 'off':
    case 'opening':
    case 'connecting':
      return only(s, name === null ? { do: 'stop-here' } : { do: 'play-here', name });
    case 'moving':
      if (name !== null && name === s.here.name) return only(s);
      return takeOver(wished(s, name), RELEASE);
    case 'on':
    case 'reconnecting': {
      const shown = pictureOf(s);
      const already =
        shown.name === name &&
        (name === null || shown.status === 'playing' || shown.status === 'tuning');
      if (already) return only(s);
      const next = wished(s, name);
      return only(s.phase === 'on' ? settle(next, false) : next);
    }
  }
}

function timeout(s: CastState, id: number): CastStep {
  if (s.wait?.id !== id) return only(s);
  const now = waitFor(s, null);
  switch (s.wait.kind) {
    case 'script':
      return end(now, { kind: 'no-script' }, leave(s));
    case 'list':
      return end(now, null, leave(s));
    case 'word':
      return end(now, { kind: 'no-answer', tv: s.tv }, leave(s));
    case 'move':
      return stayHere(now, { kind: 'could-not-play', tv: s.tv, station: s.here.name ?? '' });
    case 'beat':
      return only(settle({ ...now, asking: true }));
    case 'answer':
      return search(now);
    case 'find':
      return end(
        now,
        { kind: 'unreachable', tv: s.tv },
        { do: 'leave', attempt: s.attempt, close: false },
        ...holding(s),
      );
  }
}

/** What Google reports, of the try in hand. */
function reported(s: CastState, event: SenderEvent): CastStep {
  const early = s.phase === 'opening' || s.phase === 'connecting';
  switch (event.type) {
    case 'listing':
      return only(s.wait?.kind === 'script' ? waitFor(s, 'list', LIST_MS) : s);
    case 'needs-tap':
      return s.phase === 'opening' ? end(s, { kind: 'tap-again' }) : only(s);
    case 'no-script':
      return s.phase === 'opening' ? end(s, { kind: 'no-script' }) : only(s);
    case 'closed':
      return s.phase === 'opening' ? end(s, null) : only(s);
    case 'failed':
      // Looking for a TV again has an end of its own, and may yet come off.
      return early ? end(s, { kind: 'no-answer', tv: s.tv }, leave(s)) : only(s);
    case 'chosen': {
      if (s.phase !== 'opening') return only(s);
      return only(waitFor({ ...s, phase: 'connecting', tv: event.tv }, 'word', FIRST_WORD_MS));
    }
    case 'connected': {
      const now = {
        ...s,
        linked: true,
        tv: event.tv ?? s.tv,
        session: event.session,
      };
      if (s.phase === 'opening') {
        return only(waitFor({ ...now, phase: 'connecting' }, 'word', FIRST_WORD_MS));
      }
      // The line was away for a moment: ask what was missed.
      if (s.phase === 'on') return only(settle({ ...now, asking: true }, false));
      return only(now);
    }
    case 'said':
      return said(s, event.state);
    case 'volume':
      return only(event.level === s.volume ? s : { ...s, volume: event.level });
    case 'lost':
      if (s.phase === 'on') return search(s);
      // The TV may have the station already. Without a line to it, giving up could not silence it.
      return only(
        { ...s, linked: false },
        ...(s.phase === 'moving'
          ? [{ do: 'rejoin' as const, attempt: s.attempt, session: s.session }]
          : []),
      );
    case 'ended': {
      const note: CastNote = { kind: 'stopped', tv: s.tv };
      if (early) return end(s, { kind: 'no-answer', tv: s.tv });
      return end(s, note, ...(isRemote(s) ? holding(s) : []));
    }
  }
}

function resumed(s: CastState, mark: CastMark): CastStep {
  if (s.phase !== 'off') return only(s);
  const { client, session, tv, n, picture } = mark;
  return search({ ...s, client, session, tv, n, picture, note: null });
}

export function castStep(s: CastState, event: CastEvent): CastStep {
  switch (event.type) {
    case 'tap':
      return tap(s, event.at);
    case 'play':
      return want(s, event.name);
    case 'stop':
      return want(s, null);
    case 'turn': {
      if (!isRemote(s) || !s.linked || typeof s.volume !== 'number') return only(s);
      const level = Math.min(1, Math.max(0, event.level));
      return only({ ...s, volume: level }, { do: 'turn', level });
    }
    case 'here': {
      const now = { ...s, here: event.here };
      const sounds = event.here.status === 'sounding';
      // A call, or its stream dropped: the TV carries on with what it was asked for.
      if (s.phase === 'moving' && !sounds) return takeOver(now, RELEASE);
      return only(now, ...(isRemote(s) && event.here.status !== 'quiet' ? [RELEASE] : []));
    }
    case 'resume':
      return resumed(s, event.mark);
    case 'left': {
      const name = s.phase === 'moving' ? s.here.name : pictureOf(s).name;
      return isAway(s) && name === event.name ? want(s, null) : only(s);
    }
    case 'sleep': {
      const now = { ...s, asleep: true };
      return only(isRemote(s) ? waitFor(now, null) : now);
    }
    case 'wake': {
      const now = { ...s, asleep: false };
      if (s.phase === 'on') return only(waitFor({ ...now, asking: true }, 'answer', WAKE_MS));
      return s.phase === 'reconnecting' ? search(now) : only(now);
    }
    case 'timeout':
      return timeout(s, event.id);
    default: {
      if (s.phase !== 'off' && event.attempt === s.attempt) return reported(s, event);
      // A TV that connects after it was given up is let go at once.
      const late = event.type === 'connected' && event.attempt !== s.attempt;
      return only(s, ...(late ? [leave({ attempt: event.attempt, others: null })] : []));
    }
  }
}
