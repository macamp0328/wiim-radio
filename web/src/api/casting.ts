// What the cast machine (`castMachine.ts`) needs around it: its timers, the messages said again
// until they are answered, its effects, and what is kept to find the TV again. The store owns the
// speaker and the deck, and hands in what this needs of them, as it does for `comeback.ts`.
import {
  type CastEffect,
  type CastEvent,
  type CastMark,
  type CastState,
  type CastStep,
  castOff,
  castStep,
  FIND_AGAIN_MS,
  type Here,
  isAway,
  markOf,
  outgoing,
} from './castMachine';
import type { CastSender } from './castSender';

/** The tab's own note of its cast, for a reload. Gone with the tab: Chrome does not rejoin across tabs. */
export const CAST_KEY = 'cast';
/** The TV this device was casting to, by name, for a page opened afresh. */
export const CAST_TV_KEY = 'cast-tv';
/** A cast heard from longer ago than this is not looked for again: that would ask Google with no tap. */
export const REJOIN_WITHIN_MS = 60 * 60_000;
/** While casting, the note is written again this often, to say that it still is. */
export const MARK_EVERY_MS = 60_000;

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface CastOptions {
  sender: CastSender;
  /** Where the tab keeps its note. Default: the tab's own storage. `null` keeps nothing. */
  tabStorage?: Kept | null;
  /** This phone's name to the TV. Default: a random one. */
  client?: string;
}

/** What the store lends. */
export interface Radio {
  /** The store's own guarded read and write of the device's storage. */
  remember(key: string, value?: string): string | null;
  /** The machine moved on. */
  moved(state: CastState, before: CastState): void;
  playHere(name: string): Promise<void> | void;
  stopHere(): void;
  release(): void;
  hold(name: string): void;
}

export interface Casting {
  get(): CastState;
  /** Tell the machine. Settles when what it set off on this phone has. */
  tell(event: CastEvent): Promise<void>;
  /** What this phone's own speaker does now. Saying the same again does nothing. */
  here(now: Here): void;
  /** Start: look for the TV of a page that was loaded again. Before this nothing is asked of anyone. */
  open(): void;
  close(): void;
}

function tabStorage(): Kept | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

const randomId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

/** The note, if it is one of ours and fresh. */
function readMark(text: string | null | undefined): CastMark | null {
  try {
    const { at, mark } = JSON.parse(text ?? '') as { at: number; mark: CastMark };
    const age = Date.now() - at;
    if (!(age < REJOIN_WITHIN_MS)) return null;
    const { client, session, tv, n, picture } = mark;
    const good =
      [client, session, picture.status].every((word) => typeof word === 'string' && word) &&
      Number.isFinite(n);
    return good ? { client, session, tv, n, picture } : null;
  } catch {
    return null; // nothing kept, or nothing we wrote
  }
}

export function createCasting(options: CastOptions, radio: Radio): Casting {
  const { sender } = options;
  const tab = options.tabStorage === undefined ? tabStorage() : options.tabStorage;

  const keep = (text: string | null): void => {
    try {
      if (text === null) tab?.removeItem(CAST_KEY);
      else tab?.setItem(CAST_KEY, text);
    } catch {
      // storage that will not answer is the same as none
    }
  };
  const kept = (): string | null => {
    try {
      return tab?.getItem(CAST_KEY) ?? null;
    } catch {
      return null;
    }
  };

  // Known from the first moment, so that the page starts no sound while it looks for its TV.
  const asleep = typeof document !== 'undefined' && document.hidden;
  const mark = readMark(kept());
  const tv = radio.remember(CAST_TV_KEY);
  const fresh = castOff(options.client ?? randomId(), {
    asleep,
    note: tv && !mark ? { kind: 'last', tv } : null,
  });
  const first: CastStep = mark
    ? castStep(fresh, { type: 'resume', mark })
    : { state: fresh, effects: [] };
  let state = first.state;

  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  let waiting: number | null = null;
  let sayTimer: ReturnType<typeof setInterval> | undefined;
  let saying = '';
  let findTimer: ReturnType<typeof setInterval> | undefined;
  let markedAt = 0;
  let marked = '';

  function wait(): void {
    const { wait } = state;
    if ((wait?.id ?? null) === waiting) return;
    clearTimeout(waitTimer);
    waiting = wait?.id ?? null;
    if (wait) {
      waitTimer = setTimeout(() => void tell({ type: 'timeout', id: wait.id }), wait.ms);
    }
  }

  /** One try to find the TV again can go astray without a word, so while it is looked for it is tried again. */
  function find(): void {
    const looking = state.phase === 'reconnecting' && !state.asleep;
    if (looking === (findTimer !== undefined)) return;
    clearInterval(findTimer);
    findTimer = looking
      ? setInterval(() => sender.rejoin(state.attempt, state.session, true), FIND_AGAIN_MS)
      : undefined;
  }

  /** Say what is due: now if it is news, and again until it is answered. */
  function say(): void {
    const due = outgoing(state);
    const now = due ? JSON.stringify(due) : '';
    if (now === saying) return;
    const spoken = saying !== '';
    saying = now;
    clearInterval(sayTimer);
    if (!due) return;
    const send = () => {
      sender.send(due.message);
      writeMark();
    };
    // Once it has answered, a "how are you" can wait its turn, unless there is something to ask.
    if (!spoken || due.message.type === 'want' || state.asking) send();
    sayTimer = setInterval(send, due.every);
  }

  function writeMark(): void {
    const mark = markOf(state);
    const text = mark ? JSON.stringify(mark) : '';
    const at = Date.now();
    if (text === marked && (!mark || at - markedAt < MARK_EVERY_MS)) return;
    marked = text;
    markedAt = at;
    keep(mark ? JSON.stringify({ at, mark }) : null);
  }

  function run(effect: CastEffect): Promise<void> | void {
    switch (effect.do) {
      case 'choose':
        return sender.choose(effect.attempt);
      case 'rejoin':
        return sender.rejoin(effect.attempt, effect.session);
      case 'leave':
        return sender.leave(effect.attempt, effect.close);
      case 'send':
        return sender.send(effect.message);
      case 'turn':
        return sender.turn(effect.level);
      case 'play-here':
        return radio.playHere(effect.name);
      case 'stop-here':
        return radio.stopHere();
      case 'release':
        return radio.release();
      case 'hold':
        return radio.hold(effect.name);
    }
  }

  // An effect may set off the next event before it returns: one at a time, in order.
  const queue: CastEvent[] = [];
  let busy = false;

  async function tell(event: CastEvent): Promise<void> {
    queue.push(event);
    if (busy) return;
    busy = true;
    const under: (Promise<void> | void)[] = [];
    try {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const step = castStep(state, next);
        const before = state;
        state = step.state;
        if (state !== before) {
          wait();
          find();
          say();
          writeMark();
          if (isAway(state) !== isAway(before) || state.tv !== before.tv) {
            radio.remember(CAST_TV_KEY, isAway(state) ? (state.tv ?? '') : '');
          }
          radio.moved(state, before);
        }
        for (const effect of step.effects) under.push(run(effect));
      }
    } finally {
      busy = false;
    }
    await Promise.all(under);
  }

  const unlisten = sender.subscribe((event) => void tell(event));
  const onVisible = () => void tell({ type: document.hidden ? 'sleep' : 'wake' });

  let opened = false;
  let lastHere = state.here;
  return {
    get: () => state,
    tell,
    here(now) {
      if (now.name === lastHere.name && now.status === lastHere.status) return;
      lastHere = now;
      void tell({ type: 'here', here: now });
    },
    open() {
      if (opened) return;
      opened = true;
      document.addEventListener('visibilitychange', onVisible);
      if (!mark && kept() !== null) keep(null); // too old
      wait();
      find();
      for (const effect of first.effects) void run(effect);
    },
    close() {
      clearTimeout(waitTimer);
      clearInterval(sayTimer);
      clearInterval(findTimer);
      document.removeEventListener('visibilitychange', onVisible);
      unlisten();
    },
  };
}
