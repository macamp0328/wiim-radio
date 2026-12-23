// The Guide's states that no named sample set has, for its bench page and its tests: a schedule
// still being read, an ask that never answers or fails, a station with no guide. Sample data only:
// nothing here reaches a network.
import { type ReactNode, useEffect, useState } from 'react';
import type { Fetch, GuideAnswer, SampleSet, SampleSetName, StoreOptions } from '../../api';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  OnAirSample,
  sampleSet,
} from '../../api';

/** A sample set with its guide changed. */
export function sampleWith(
  change: (guide: GuideAnswer) => void,
  name: SampleSetName = 'house',
): SampleSet {
  const set = sampleSet(name);
  change(set.guide);
  return set;
}

/** Just after the server restarts: not ready, and no station's schedule read yet. */
export function afterRestart(): SampleSet {
  return sampleWith((guide) => {
    guide.ready = false;
    for (const row of guide.stations) Object.assign(row, { state: 'waiting', shows: [] });
  });
}

/** One station has no schedule to read (KEXP's row here), and one failed and holds nothing. */
export function missingSchedule(): SampleSet {
  return sampleWith((guide) => {
    Object.assign(guide.stations[2] ?? {}, { state: 'none', shows: [] });
    Object.assign(guide.stations[14] ?? {}, { state: 'failing', shows: [] });
  });
}

/** Show a piece against a set made here, made once. */
export function WithSet({ make, children }: { make: () => SampleSet; children: ReactNode }) {
  const [set] = useState(make);
  return <OnAirSample set={set}>{children}</OnAirSample>;
}

/** A store whose guide has not arrived: it never will (`loading`), or the ask fails (`failed`). */
export function guidelessStore(how: 'loading' | 'failed', asked: () => void = () => {}) {
  const server = createSampleServer({ set: 'house' });
  const fetch: Fetch = (input, init) => {
    if (!input.endsWith('/api/guide')) return server.fetch(input, init);
    asked();
    if (how === 'loading') return new Promise<Response>(() => {});
    return Promise.resolve(new Response('{"ok":false}', { status: 500 }));
  };
  return createStore({
    client: createClient({ fetch }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
    initial: { mode: server.state.mode, phone: server.state.phone },
    seed: { ...server.seed(), guide: undefined } as unknown as StoreOptions['seed'],
  });
}

export function WithoutGuide({
  how,
  children,
}: {
  how: 'loading' | 'failed';
  children: ReactNode;
}) {
  const [store] = useState(() => guidelessStore(how));
  useEffect(() => () => store.destroy(), [store]);
  return <OnAirProvider store={store}>{children}</OnAirProvider>;
}
