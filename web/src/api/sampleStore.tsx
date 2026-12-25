// Stores on the sample sets, for the bench and the tests. A file of its own, apart from react.tsx, so
// that the bundler can put the sample server and the fixtures in the bench's chunk and keep them out
// of what the page loads (#137). Nothing the page draws may use it.
import { type ReactNode, useState } from 'react';
import { createSampleAudio, type SampleAudio } from './audio';
import type { CastOptions } from './casting';
import { createClient } from './client';
import type { SampleSet, SampleSetName } from './fixtures/sets';
import { OnAirProvider } from './react';
import { createSampleServer, type SampleServer, type SampleServerOptions } from './sample';
import { createStore, type Store } from './store';

export interface SampleStore {
  store: Store;
  server: SampleServer;
  audio: SampleAudio;
}

export interface SampleStoreOptions
  extends Pick<SampleServerOptions, 'clock' | 'switchMs' | 'latencyMs'> {
  set?: SampleSetName | SampleSet;
  audio?: SampleAudio;
  /** A way to a pretend TV (`createSampleSender`). Default: none. */
  cast?: CastOptions;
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
    ...(options.cast ? { cast: options.cast } : {}),
    ...(options.ask || server.state.locked ? {} : { seed: server.seed() }),
  });
  return { store, server, audio };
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
