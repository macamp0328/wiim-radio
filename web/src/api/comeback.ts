// Coming back to the station this phone last had (#297): what the device keeps, when a return takes
// it up, and the word between tabs that stops a second one joining in. The store (`store.ts`) owns the phone's
// state and the speaker, and hands in what this needs of them.
import { takeReload } from './reload';
import type { Mode, NowAnswer, PhoneState, Station } from './types';

/** The last station this phone had, by name: a slot can change owners. */
export const LAST_KEY = 'last';
/** A browser that refuses sound says so at once. Longer than this, and the stream is on its way. */
export const ASKING_MS = 100;
/** Where the site's tabs ask each other whether one of them is sounding. */
export const TABS_CHANNEL = 'onair-sounding';
/** A tab that sounds answers well within this; silence means none does. */
export const ANSWER_MS = 200;
const ASK = 'sounding?';
const YES = 'sounding';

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

/** The slice of `BroadcastChannel` used here. It works on plain http too, as the house's page is. */
export interface Tabs {
  postMessage(message: string): void;
  onmessage: ((event: MessageEvent) => void) | null;
  close(): void;
}

/** What the store lends. */
export interface Phone {
  /** The store's own guarded read and write of the device's storage. */
  remember(key: string, value?: string): string | null;
  /** Ask the speaker for a station's stream, at that station's volume. */
  play(station: Pick<Station, 'url' | 'loudness'>): Promise<void>;
  /** Let go of the stream: nothing of it is held or downloaded. */
  letGo(): void;
  now(): {
    now: NowAnswer | null;
    locked: boolean;
    mode: Mode;
    phone: PhoneState;
    /** This page casts to a TV, or looks for one it was casting to (#334). */
    casting: boolean;
  };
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
  /** The other pages of this site in this browser. Default: the browser's own channel. */
  tabs?: Tabs | null;
}

export function createComeBack(options: ComeBackOptions, phone: Phone) {
  /** Still to come back, until it is done or the person does something first. */
  let pending = true;
  let silent = options.reloaded ?? takeReload();
  let askingTimer: ReturnType<typeof setTimeout> | undefined;
  let tabs: Tabs | null | undefined = options.tabs;
  let live = false;
  let answeredYes: (() => void) | null = null;

  /** The channel, opened when first wanted: to ask, or to be there to answer. */
  function channel(): Tabs | null {
    if (tabs === undefined) {
      tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(TABS_CHANNEL);
    }
    if (tabs && !tabs.onmessage) {
      const open = tabs;
      open.onmessage = (event) => {
        if (event.data === ASK && live) open.postMessage(YES);
        else if (event.data === YES) answeredYes?.();
      };
    }
    return tabs;
  }

  const answered = () => clearTimeout(askingTimer);
  const forget = () => phone.remember(LAST_KEY, '');

  function soundingElsewhere(): Promise<boolean> {
    const open = channel();
    if (!open) return Promise.resolve(false);
    return new Promise((resolve) => {
      const done = (found: boolean) => {
        clearTimeout(timer);
        answeredYes = null;
        resolve(found);
      };
      const timer = setTimeout(() => done(false), ANSWER_MS);
      answeredYes = () => done(true);
      open.postMessage(ASK);
    });
  }

  /**
   * Ask the browser for sound with no tap behind it. It stays "ready" while the browser makes up its
   * mind, so a refusal shows nothing: no tuning, no light, no error.
   */
  async function tryOnReturn(station: Station, mine: number): Promise<void> {
    const waking = () => {
      const { slot, status } = phone.now().phone;
      if (mine !== phone.connection() || slot === null || status !== 'paused') return;
      phone.setPhone({ slot, status: 'loading' });
      phone.watchForSilence();
    };
    try {
      const asked = phone.play(station);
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
      // The browser would go on downloading what nobody hears, and the station would count a listener.
      // It never sounded, so no lock screen holds it, and a tap asks for the stream afresh.
      phone.letGo();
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
      pending = false;
    },
    /** The stream answered, or the try was given up. */
    answered,
    /** Whether this page sounds now, which is what it answers another tab. */
    sounding(now: boolean): void {
      live = now;
      if (now) channel();
    },
    close(): void {
      tabs?.close();
      tabs = null;
    },
    /**
     * Once, on the first answer a visible page gets: take up the station this phone had. Never the
     * house's page, which plays nothing here. While it casts, nothing is taken up; if
     * the cast ends with nothing held, a later answer takes the station up, and never with a sound.
     */
    async comeBack(): Promise<void> {
      const at = phone.now();
      if (!pending || !at.now || at.locked || document.hidden) return;
      if (at.casting) {
        silent = true;
        return;
      }
      pending = false;
      if (at.mode !== 'phone' || at.phone.slot !== null) return;
      // Read now, not when the page opened: a tab opened behind others hears of a Stop since.
      const kept = readLast(phone.remember(LAST_KEY));
      if (!kept) return;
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
      if (kept.as !== 'on' || silent || named) return;
      if (await soundingElsewhere()) return;
      if (mine !== phone.connection()) return; // the person got there first
      await tryOnReturn(station, mine);
    },
  };
}
