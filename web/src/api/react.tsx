// The hook every feature uses, and the provider that points it at a sample set.
//
//   const { stations, playing, actions } = useOnAir();
//
// It needs nothing mounted above it: with no provider it reads one module-level store (sample data
// under `npm run dev` and in tests, the real server in a build and under `npm run dev:trial`).
// Wrap a subtree in `<OnAirSample set="stopped">` to make it read a named sample set instead, with
// actions that act on that sample and no network.
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { createBrowserAudio, createSampleAudio, type PhoneAudio, type SampleAudio } from './audio';
import { createClient } from './client';
import { isSampleSetName, type SampleSet, type SampleSetName } from './fixtures/sets';
import { createSampleServer, type SampleServer, type SampleServerOptions } from './sample';
import { createStore, type OnAir, type Store } from './store';

const StoreContext = createContext<Store | null>(null);

export interface SampleStore {
  store: Store;
  server: SampleServer;
  audio: SampleAudio;
}

export interface SampleStoreOptions
  extends Pick<SampleServerOptions, 'clock' | 'switchMs' | 'latencyMs'> {
  set?: SampleSetName | SampleSet;
  audio?: SampleAudio;
  /** Start with no answers and ask the sample server, as a real page would. Default: start already showing. */
  ask?: boolean;
}

/**
 * A store on a sample set. By default it starts already showing the set (no flash of "loading"), it
 * does not poll and it remembers nothing on the device. Use it directly in a test that wants the
 * sample server's `calls` or the pretend speaker's `log`; otherwise use `<OnAirSample>`.
 */
export function createSampleStore(options: SampleStoreOptions = {}): SampleStore {
  const server = createSampleServer({
    set: options.set ?? 'house',
    clock: options.clock,
    switchMs: options.switchMs,
    latencyMs: options.latencyMs,
  });
  const audio = options.audio ?? createSampleAudio();
  const { mode, phone } = server.state;
  const store = createStore({
    client: createClient({ fetch: server.fetch }),
    audio,
    storage: null,
    poll: false,
    clock: options.clock,
    initial: { mode, phone },
    ...(options.ask ? {} : { seed: server.seed() }),
  });
  return { store, server, audio };
}

export interface OnAirProviderProps {
  store: Store;
  children?: ReactNode;
}

/** Point `useOnAir()` below this at a store you made (see `createSampleStore`). */
export function OnAirProvider({ store, children }: OnAirProviderProps) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export interface OnAirSampleProps extends SampleStoreOptions {
  children?: ReactNode;
}

/**
 * Make `useOnAir()` inside it read a named sample set. Actions act on the sample (a key latches,
 * Save fills the list...) and never touch the network or a speaker.
 *
 *   <OnAirSample set="stopped"><Keys /></OnAirSample>
 */
export function OnAirSample({ children, ...options }: OnAirSampleProps) {
  // One store for the life of the provider. A different `set` makes a new one.
  const [made, setMade] = useState(() => ({ set: options.set, ...createSampleStore(options) }));
  let current = made;
  if (made.set !== options.set) {
    current = { set: options.set, ...createSampleStore(options) };
    setMade(current);
  }
  // No `destroy()` on the way out: the store's timers already stop when its last listener leaves, and
  // StrictMode runs an effect's cleanup once on a store that is then used again (#128).
  return <OnAirProvider store={current.store}>{children}</OnAirProvider>;
}

// ---- the store used when nothing is mounted above ----

/** The sample set `npm run dev` shows: `?sample=<name>` on the address, else `house`. */
export function sampleFromAddress(search: string): SampleSetName {
  const name = new URLSearchParams(search).get('sample');
  return isSampleSetName(name) ? name : 'house';
}

// The sample sets are used in the dev server and in tests; a build and `dev:trial` talk to `/api`.
let shared: Store | null = null;

function sharedStore(): Store {
  if (shared) return shared;
  // Written out, not `usesSampleData(...)`: the bundler has to see the answer before it decides what
  // to keep, or the sample server and fixtures ship in the production build (#137, build.test.ts).
  if (import.meta.env.MODE === 'development' || import.meta.env.MODE === 'test') {
    const set = sampleFromAddress(globalThis.location?.search ?? '');
    // Through the same client as the real thing, with a moment's delay so loading can be seen, and
    // a switch that takes a couple of seconds so Tuning in can be seen.
    const testing = import.meta.env.MODE === 'test';
    const server = createSampleServer({
      set,
      switchMs: testing ? 0 : 2600,
      latencyMs: testing ? 0 : 120,
    });
    shared = createStore({
      client: createClient({ fetch: server.fetch }),
      audio: createSampleAudio(),
      storage: null,
      initial: { mode: server.state.mode, phone: server.state.phone },
    });
  } else {
    const audio: PhoneAudio = createBrowserAudio();
    shared = createStore({ client: createClient(), audio });
  }
  return shared;
}

/** For tests of this folder: forget the shared store so the next `useOnAir()` makes a new one. */
export function resetSharedStore(): void {
  shared?.destroy();
  shared = null;
}

// ---- hooks ----

function useStore(): Store {
  return useContext(StoreContext) ?? sharedStore();
}

/** Everything a feature needs: stations, what is playing, the mode, the actions. See `OnAir`. */
export function useOnAir(): OnAir {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/**
 * The server's clock in seconds, re-read every `everyMs` while the page is visible, for drawing
 * song progress with `songProgress(station, now)`. The phone's own clock is not trusted.
 */
export function useServerClock(everyMs = 5000): number {
  const { serverNow } = useOnAir();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) tick((n) => n + 1);
    }, everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return serverNow();
}
