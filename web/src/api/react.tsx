// The hook every feature uses, and the provider that points it at a sample set.
//
//   const { stations, playing, actions } = useOnAir();
//
// It needs nothing mounted above it: with no provider it reads one module-level store (sample data
// under `npm run dev` and in tests, the real server in a build and under `npm run dev:trial`).
// Wrap a subtree in `<OnAirSample set="stopped">` (sampleStore.tsx) to make it read a named sample set
// instead, with actions that act on that sample and no network.
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { createBrowserAudio, createSampleAudio, type PhoneAudio } from './audio';
import { castOptions } from './castStart';
import { createClient } from './client';
import { isSampleSetName, type SampleSetName } from './fixtures/sets';
import { createSampleServer } from './sample';
import { createStore, type OnAir, type Store } from './store';

const StoreContext = createContext<Store | null>(null);

export interface OnAirProviderProps {
  store: Store;
  children?: ReactNode;
}

/** Point `useOnAir()` below this at a store you made (see `createSampleStore`). */
export function OnAirProvider({ store, children }: OnAirProviderProps) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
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
  // Written out here, not behind a helper: the bundler has to see the answer before it decides what
  // to keep, or the sample server and fixtures ship in the production build (#137; vite.config.ts stops it).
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
    shared = createStore({ client: createClient(), audio, cast: castOptions() });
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
