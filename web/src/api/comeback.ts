// Coming back to the station this phone last had (#297): what the device keeps, when a return takes
// it up, and the lock that stops a second tab joining in. The store (`store.ts`) owns the phone's
// state and the speaker, and hands in what this needs of them.
import type { PhoneAudio } from './audio';
import { takeReload } from './reload';
import type { Mode, NowAnswer, PhoneState } from './types';

/** The last station this phone had, by name: a slot can change owners. */
export const LAST_KEY = 'last';
/** A browser that refuses sound says so at once. Longer than this, and the stream is on its way. */
export const ASKING_MS = 100;
/** The name of the lock a page holds while it sounds. */
export const SOUNDING_LOCK = 'onair-sounding';

/**
 * What is kept of the station. `on`: it was meant to sound, so coming back plays it. `paused`: it
 * was held without a sound, so it is held again. `stopped`: only the name is kept.
 */
export interface Last {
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

export type Locks = Pick<LockManager, 'request' | 'query'>;

/** What the store lends. */
export interface Phone {
  /** The store's own guarded read and write of the device's storage. */
  remember(key: string, value?: string): string | null;
  audio: PhoneAudio;
  now(): { now: NowAnswer | null; locked: boolean; mode: Mode; phone: PhoneState };
  setPhone(phone: PhoneState): void;
  /** Say which station a page came back to stopped. */
  setLast(name: string): void;
  /** Forget the try in hand. */
  settle(): void;
  /** The number of the try in hand: it moves when anything else takes the phone. */
  connection(): number;
  watchForSilence(): void;
  lose(): void;
}

export interface ComeBackOptions {
  /** The page loaded itself again (`useFreshPage`): it starts no sound. Default: read the note. */
  reloaded?: boolean;
  /** The other pages of this site in this browser. Default: the browser's own locks. */
  locks?: Locks | null;
}

export function createComeBack(options: ComeBackOptions, phone: Phone) {
  /** What to come back to, until it is done or the person does something first. */
  let pending = readLast(phone.remember(LAST_KEY));
  const reloaded = options.reloaded ?? takeReload();
  const locks = options.locks === undefined ? (globalThis.navigator?.locks ?? null) : options.locks;
  let askingTimer: ReturnType<typeof setTimeout> | undefined;
  let release: (() => void) | null = null;

  const answered = () => clearTimeout(askingTimer);
  const forget = () => phone.remember(LAST_KEY, '');

  async function soundingElsewhere(): Promise<boolean> {
    try {
      const found = await locks?.query();
      return Boolean(found?.held?.some((lock) => lock.name === SOUNDING_LOCK));
    } catch {
      return false;
    }
  }

  /**
   * Ask the browser for sound with no tap behind it. It stays "ready" while the browser makes up its
   * mind, so a refusal shows nothing: no tuning, no light, no error.
   */
  async function tryOnReturn(url: string, mine: number): Promise<void> {
    const waking = () => {
      const { slot, status } = phone.now().phone;
      if (mine !== phone.connection() || slot === null || status !== 'paused') return;
      phone.setPhone({ slot, status: 'loading' });
      phone.watchForSilence();
    };
    try {
      const asked = phone.audio.play(url);
      askingTimer = setTimeout(waking, ASKING_MS);
      await asked;
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      if (mine !== phone.connection() || name === 'AbortError') return;
      answered();
      if (name !== 'NotAllowedError') {
        waking();
        phone.lose();
        return;
      }
      const { slot } = phone.now().phone;
      if (slot === null) return;
      phone.settle();
      phone.setPhone({ slot, status: 'paused', ready: true });
    }
  }

  return {
    keep(name: string | undefined, as: Last['as']): void {
      if (name) phone.remember(LAST_KEY, JSON.stringify({ name, as }));
    },
    forget,
    /** The person did something first: there is nothing left to come back to. */
    drop(): void {
      pending = null;
    },
    /** The stream answered, or the try was given up. */
    answered,
    /** Hold the lock while this page sounds, and let it go when it does not. */
    sounding(live: boolean): void {
      if (!live) {
        release?.();
        release = null;
        return;
      }
      if (release || !locks) return;
      const held = new Promise<void>((done) => {
        release = done;
      });
      locks.request(SOUNDING_LOCK, { mode: 'shared' }, () => held).catch(() => {});
    },
    /**
     * Once, on the first answer a visible page gets: take up the station this phone had. Never the
     * house's. A page whose person chose House is left alone.
     */
    async comeBack(): Promise<void> {
      const kept = pending;
      const at = phone.now();
      if (!kept || !at.now || at.locked || document.hidden) return;
      pending = null;
      if (at.mode !== 'phone' || at.phone.slot !== null) return;
      const station = at.now.stations.find((s) => s.name === kept.name);
      if (!station) {
        forget(); // it has left the lineup: nothing to say
        return;
      }
      if (kept.as === 'stopped') {
        phone.setLast(station.name);
        return;
      }
      if (!station.url) return;
      // Ready: held without a sound, one tap away. Nothing on the page says it plays.
      phone.settle();
      const mine = phone.connection();
      phone.setPhone({ slot: station.slot, status: 'paused', ready: true });
      // A link that names a station opens that station's list, and starts nothing.
      const named = /^#\/?last10\/./.test(globalThis.location?.hash ?? '');
      if (kept.as !== 'on' || reloaded || named) return;
      if (await soundingElsewhere()) return;
      if (mine !== phone.connection()) return; // the person got there first
      await tryOnReturn(station.url, mine);
    },
  };
}
