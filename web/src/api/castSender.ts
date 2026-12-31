// The way to a TV (#334): Google's Cast script for web pages behind a small interface, so that the
// cast machine never meets it, and a pretend one for tests and the bench, as `createSampleAudio` is
// for the speaker.
//
// Nothing is asked of Google until `choose` (the listener's tap) or `rejoin` (this tab was casting a
// moment ago): making a sender loads nothing.
//
// Choosing a TV and speaking to it work on a real one. How a page finds its session again on Android is
// from Chromium's source and Google's script, run against each other (#334). Still from the documents
// alone: what a second phone finds, and `SessionStatus` telling a line that dropped from a session that
// ended. The machine has a way out where any of them turns out otherwise.
import type { SenderEvent } from './castMachine';
import { CAST_CHANNEL, type PhoneMessage, readTvState } from './castMessages';

export interface CastSender {
  /** Load Google's script if it is not there, then open Chrome's list of TVs. */
  choose(attempt: number): void;
  /**
   * Find the TV again: the session in hand, or the one with this id. `again`: that has not done it yet. A new line is
   * asked for only where there is none, or the one in hand is closed.
   */
  rejoin(attempt: number, session: string | null, again?: boolean): void;
  /** Say something to the TV. It may never arrive. */
  send(message: PhoneMessage): void;
  /** Set how loud the TV is, 0 to 1. Only ever what the listener asked for. */
  turn(level: number): void;
  /** Let go of the TV, if that try has one. `close` ends the TV's page too. */
  leave(attempt: number, close: boolean): void;
  subscribe(listener: (event: SenderEvent) => void): () => void;
}

// ---- the parts of Google's script that are used ----

interface GoogleSession {
  getSessionId(): string;
  getCastDevice(): { friendlyName?: string; volume?: { controlType?: string } | null };
  getSessionObj(): { status?: string } | null;
  addMessageListener(channel: string, listener: (channel: string, text: string) => void): void;
  sendMessage(channel: string, message: object): Promise<unknown>;
  /** Null while it is not known. */
  getVolume(): number | null;
  isMute(): boolean | null;
  setVolume(level: number): Promise<unknown>;
  setMute(mute: boolean): Promise<unknown>;
  addEventListener(type: string, listener: () => void): void;
}

interface GoogleContext {
  setOptions(options: object): void;
  requestSession(): Promise<unknown>;
  getCurrentSession(): GoogleSession | null;
  endCurrentSession(stopCasting: boolean): void;
  addEventListener(type: string, listener: (event: { sessionState: string }) => void): void;
}

/** The window, as Google's script leaves it. */
export interface CastWindow {
  document: Document;
  navigator: { userActivation?: { isActive: boolean } };
  __onGCastApiAvailable?: (available: boolean) => void;
  cast?: {
    framework?: {
      CastContext: { getInstance(): GoogleContext };
      CastContextEventType: { SESSION_STATE_CHANGED: string };
      SessionState: { SESSION_RESUMED: string; SESSION_ENDED: string };
      SessionEventType?: { VOLUME_CHANGED: string };
    };
  };
  chrome?: {
    cast?: {
      AutoJoinPolicy: { ORIGIN_SCOPED: string };
      ReceiverAction?: { CAST: string };
      SessionStatus?: { DISCONNECTED: string };
      ErrorCode?: { CANCEL: string };
      VolumeControlType?: { FIXED: string };
      requestSessionById?(id: string): void;
      addReceiverActionListener?(
        listener: (receiver: { friendlyName?: string } | null, action: string) => void,
      ): void;
    };
  };
}

/** A TV that was asked for another volume has this long to show it, */
export const HEED_MS = 2000;
/** and this long to say a word after that. One that says nothing may never have been asked. */
export const PROOF_MS = 3000;
/** Less than this asked of it may be lost in the TV's own steps (a SHIELD has 15). */
const HEED_LEAST = 0.1;

/** A line that was asked for has this long to be there. */
export const JOIN_MS = 2500;

export const CAST_SCRIPT =
  'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;

const nameOf = (session: GoogleSession): string | null =>
  session.getCastDevice()?.friendlyName || null;

/** `app` is the id Google gave the TV's page. It is public. */
export function createGoogleSender(
  app: string,
  win: CastWindow = window as unknown as CastWindow,
): CastSender {
  const listeners = new Set<(event: SenderEvent) => void>();
  const emit = (event: SenderEvent) => {
    for (const l of [...listeners]) l(event);
  };

  /** The try in hand. */
  let asked = 0;
  /** The tries that wait for the script. */
  let waiting: ((there: boolean) => void)[] = [];
  let script: HTMLScriptElement | null = null;
  let context: GoogleContext | null = null;
  /** The session in hand, and the try it belongs to. */
  let held: { attempt: number; session: GoogleSession } | null = null;
  /** The session in hand would not take a word: its line is gone, whatever it says itself. */
  let dead = false;
  /**
   * When a line was last asked for. Never two at once, and never a second beside one that is open: Android brings the
   * TV's words to the first line only, and Google's script then listens to the last. The page would still be heard by
   * the TV, and hear nothing back.
   */
  let joinedAt = Number.NEGATIVE_INFINITY;
  /** The volume last asked for, while Google is still at the one before. */
  let turning: { next: number | null } | null = null;
  /**
   * The session whose TV says that it can be turned, and does not turn (#395): a SHIELD does so when its sound goes to
   * a stereo at a fixed level. `at` is where it stays. One that moves after all is believed again.
   */
  let deaf: { id: string; at: number } | null = null;
  let heedTimer: ReturnType<typeof setTimeout> | undefined;
  /** It has not turned from `before`. Its next word says that the line is good, and so that it will not. */
  let doubt: { before: number; until: number } | null = null;
  /** This phone's "how are you", to ask for that word. */
  let hello: PhoneMessage | null = null;

  function scriptIs(there: boolean): void {
    const then = waiting;
    waiting = [];
    if (!there) dropScript();
    for (const next of then) next(there);
  }

  /** So that the next tap loads it again. */
  function dropScript(): void {
    script?.remove();
    script = null;
  }

  function ready(): GoogleContext | null {
    if (context) return context;
    const framework = win.cast?.framework;
    const cast = win.chrome?.cast;
    if (!framework || !cast) return null;
    const made = framework.CastContext.getInstance();
    made.setOptions({
      receiverApplicationId: app,
      autoJoinPolicy: cast.AutoJoinPolicy.ORIGIN_SCOPED,
      resumeSavedSession: false, // that would be a second line
    });
    joinedAt = Date.now(); // with the options, Google's script looks for the session of this browser by itself
    made.addEventListener(framework.CastContextEventType.SESSION_STATE_CHANGED, (event) => {
      const states = framework.SessionState;
      if (event.sessionState === states.SESSION_RESUMED) take(asked);
      else if (event.sessionState === states.SESSION_ENDED) over();
    });
    // It may never be called, so nothing leans on it: only the wait for the TV starts sooner.
    cast.addReceiverActionListener?.((receiver, action) => {
      if (action !== (cast.ReceiverAction?.CAST ?? 'cast')) return;
      emit({ type: 'chosen', attempt: asked, tv: receiver?.friendlyName || null });
    });
    context = made;
    return made;
  }

  /** There is a session: it belongs to this try. */
  function take(attempt: number): void {
    const session = context?.getCurrentSession();
    if (!session) return;
    if (held?.session !== session) {
      session.addMessageListener(CAST_CHANNEL, (_, text) => {
        const state = readTvState(text);
        if (state && held?.session === session) {
          emit({ type: 'said', attempt: held.attempt, state });
          judge(session);
        }
      });
      // Whoever turned it: this page, another phone, or the TV's own remote.
      session.addEventListener(
        win.cast?.framework?.SessionEventType?.VOLUME_CHANGED ?? 'volumechanged',
        () => {
          if (held?.session === session) tellVolume();
        },
      );
      turning = null;
    }
    if (held?.session !== session) dead = false;
    held = { attempt, session };
    noDoubt(); // what was asked before this may have gone with the old line
    emit({ type: 'connected', attempt, tv: nameOf(session), session: session.getSessionId() });
    tellVolume();
  }

  /** How loud the TV is, by its own word. */
  function tellVolume(): void {
    if (!held || turning) return; // its answers to a finger still on the way would pull at it
    const { attempt, session } = held;
    const fixed = win.chrome?.cast?.VolumeControlType?.FIXED ?? 'fixed';
    const mine = session.getCastDevice()?.volume?.controlType !== fixed;
    const real = session.getVolume();
    if (deaf && (deaf.id !== session.getSessionId() || (real !== null && !near(real, deaf.at)))) {
      deaf = null;
    }
    const level = session.isMute() ? 0 : real;
    emit({ type: 'volume', attempt, level: mine && !deaf ? (level ?? null) : 'fixed' });
  }

  function noDoubt(): void {
    clearTimeout(heedTimer);
    doubt = null;
  }

  /**
   * It was asked for `level` at `at`, when it was at `before`. Did it do anything? How the asking ended does not tell:
   * Chrome on Android hears nothing of a TV that will not turn, and says after 3 seconds that it failed, which is what
   * it says of a lost line too.
   */
  function heeded(session: GoogleSession, before: number | null, level: number, at: number): void {
    if (before === null || Math.abs(level - before) < HEED_LEAST) return;
    heedTimer = setTimeout(
      () => {
        const now = session.getVolume();
        if (held?.session !== session || now === null || !near(now, before)) return;
        doubt = { before, until: Date.now() + PROOF_MS };
        if (hello) send(hello);
      },
      Math.max(0, at + HEED_MS - Date.now()),
    );
  }

  /** The TV has said a word. */
  function judge(session: GoogleSession): void {
    if (!doubt) return;
    const { before, until } = doubt;
    doubt = null;
    const now = session.getVolume();
    if (Date.now() > until || now === null || !near(now, before)) return;
    deaf = { id: session.getSessionId(), at: now };
    tellVolume();
  }

  function send(message: PhoneMessage): void {
    if (message.type === 'hello') hello = message;
    // What does not arrive is said again until the TV answers.
    try {
      held?.session.sendMessage(CAST_CHANNEL, message).catch(() => {});
      dead = false;
    } catch {
      dead = true; // a closed line throws at once
    }
  }

  /** One at a time, and then only the latest: a finger asks for more than a TV can take. */
  async function turnTo(level: number): Promise<void> {
    if (!held) return;
    noDoubt(); // up and back down again is no proof
    if (turning) {
      turning.next = level;
      return;
    }
    const { session } = held;
    const mine = { next: level as number | null };
    const before = session.getVolume();
    let last = level;
    let at = Date.now();
    turning = mine;
    while (mine.next !== null && turning === mine && held?.session === session) {
      const now = mine.next;
      mine.next = null;
      last = now;
      at = Date.now();
      try {
        // In this order: a muted TV keeps its old level underneath, which may be a loud one.
        await session.setVolume(now);
        if (now > 0 && session.isMute()) await session.setMute(false);
      } catch {
        // what the TV says next is how loud it is
      }
    }
    if (turning !== mine) return;
    turning = null;
    tellVolume();
    if (held?.session === session) heeded(session, before, last, at);
  }

  function over(): void {
    if (!held) return;
    const { attempt, session } = held;
    held = null;
    const dropped = win.chrome?.cast?.SessionStatus?.DISCONNECTED ?? 'disconnected';
    emit({ type: session.getSessionObj()?.status === dropped ? 'lost' : 'ended', attempt });
  }

  function load(then: (there: boolean) => void): void {
    if (ready()) {
      then(true);
      return;
    }
    waiting.push(then);
    if (script) return;
    win.__onGCastApiAvailable = (available) => scriptIs(available && ready() !== null);
    const made = win.document.createElement('script');
    made.src = CAST_SCRIPT;
    made.onerror = () => {
      if (script === made) scriptIs(false);
    };
    script = made;
    win.document.head.append(made);
  }

  async function openList(attempt: number, from: GoogleContext): Promise<void> {
    // Chrome opens the list only right after a tap, and the script may have taken too long.
    if (win.navigator.userActivation?.isActive === false) {
      emit({ type: 'needs-tap', attempt });
      return;
    }
    emit({ type: 'listing', attempt });
    try {
      await from.requestSession();
      if (from.getCurrentSession()) take(attempt);
      else emit({ type: 'failed', attempt });
    } catch (why) {
      const cancel = win.chrome?.cast?.ErrorCode?.CANCEL ?? 'cancel';
      emit({ type: why === cancel ? 'closed' : 'failed', attempt });
    }
  }

  return {
    choose(attempt) {
      asked = attempt;
      load((there) => {
        if (attempt !== asked) return; // given up meanwhile
        if (!there || !context) emit({ type: 'no-script', attempt });
        else void openList(attempt, context);
      });
    },
    rejoin(attempt, session, again = false) {
      asked = attempt;
      // Chrome closes the line of a page that it froze in the background, with no word of it: the session is still in
      // hand, and speaking to it throws. Google's framework does not always report a new one either, so it is looked
      // for here too. A line that is open and quiet is only slow: it is spoken to again, and kept.
      if (context?.getCurrentSession()) {
        take(attempt);
        if (!dead) return;
      }
      // Not while the script is still on its way from the try before.
      if (!session || (again && waiting.length)) return;
      load((there) => {
        if (!there || attempt !== asked || Date.now() - joinedAt < JOIN_MS) return;
        joinedAt = Date.now();
        win.chrome?.cast?.requestSessionById?.(session);
      });
    },
    send,
    turn: (level) => void turnTo(level),
    leave(attempt, close) {
      if (attempt === asked) {
        asked = 0;
        // Still loading, so perhaps never to come: the next tap starts it afresh.
        if (waiting.length) {
          waiting = [];
          dropScript();
        }
      }
      if (held?.attempt !== attempt) return;
      held = null; // first: the end that follows is no news
      context?.endCurrentSession(close);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// ---- the pretend one ----

export interface SampleSender extends CastSender {
  /** What was asked of it: "choose 1", "rejoin 1 <session>", "leave 1", "close 1", "want KEXP 90.3"... */
  readonly log: string[];
  /** Report something, as Google's script would. */
  emit(event: SenderEvent): void;
}

/** A sender with no Google and no TV behind it. A test says what happens, with `emit`. */
export function createSampleSender(
  options: { onSend?: (message: PhoneMessage) => void } = {},
): SampleSender {
  const listeners = new Set<(event: SenderEvent) => void>();
  const log: string[] = [];
  return {
    log,
    emit(event) {
      for (const l of [...listeners]) l(event);
    },
    choose(attempt) {
      log.push(`choose ${attempt}`);
    },
    rejoin(attempt, session) {
      log.push(`rejoin ${attempt} ${session}`);
    },
    send(message) {
      log.push(message.type === 'want' ? `want ${message.name}` : 'hello');
      options.onSend?.(message);
    },
    turn(level) {
      log.push(`turn ${level}`);
    },
    leave(attempt, close) {
      log.push(`${close ? 'close' : 'leave'} ${attempt}`);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
