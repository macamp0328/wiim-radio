// Last 10 in each of its states, on a copy of the shell's sheet. Most states are a named sample set;
// the ones the sets do not hold (a news station's shows, a list that would not load...) answer
// the history request themselves.
import { type ReactNode, useEffect, useState } from 'react';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  type HistoryEntry,
  OnAirProvider,
  OnAirSample,
  sampleSet,
} from '../../api';
import { defineBench } from '../../bench/types';
import Last10 from './index';

/** The sheet as the shell draws it round the feature, with a close key that does nothing. */
function OnPaper({ slot }: { slot?: string }) {
  return (
    <div className="sheet last10-bench">
      <span className="sheet-close" aria-hidden="true">
        X
      </span>
      <div className="sheet-body">
        <div data-slot="last10">
          <Last10 slot={slot} />
        </div>
      </div>
    </div>
  );
}

/** What the history request gets: these lines, no answer ever, or a failure. */
export type Past = ((now: number, station: string) => HistoryEntry[]) | 'never' | 'fail';

/**
 * A store on `house` whose server answers the history of one slot differently. With lines of its
 * own the sheet starts with them; with `old` it starts with the sample's and then cannot refresh.
 */
export function Scene({
  slot,
  past,
  old = false,
  children,
}: {
  slot: number;
  past: Past;
  old?: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() => {
    const server = createSampleServer({ set: 'house' });
    const seed = server.seed();
    const name = seed.now.stations.find((s) => s.slot === slot)?.name ?? '';
    const mine =
      typeof past === 'function' ? { slot, name, entries: past(seed.now.now, name) } : null;
    if (mine) seed.history[slot] = mine;
    else if (!old) delete seed.history[slot];
    return createStore({
      client: createClient({
        fetch: (input, init) => {
          if (input !== `/api/history/${slot}`) return server.fetch(input, init);
          if (past === 'never') return new Promise<Response>(() => {});
          if (past === 'fail') return Promise.reject(new TypeError('offline'));
          return Promise.resolve(new Response(JSON.stringify(mine)));
        },
      }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      seed,
    });
  });
  useEffect(() => () => store.destroy(), [store]);
  return <OnAirProvider store={store}>{children}</OnAirProvider>;
}

/** A news station reports shows, not songs, and may not have said anything since days ago. */
export const shows = (now: number, station: string): HistoryEntry[] =>
  ['Here & Now', 'Fresh Air', 'All Things Considered', 'The Daily', 'Marketplace'].map(
    (title, i) => ({
      seen: now - i * i * 40_000,
      station,
      title,
      kind: 'programme',
    }),
  );

const longNames = (now: number, station: string): HistoryEntry[] => [
  {
    seen: now - 200,
    station,
    title: 'A Very Long Song Title That Goes On Well Past the Width of Any Phone Ever Made',
    artist: 'An Orchestra With a Very Long Name Indeed, Conducted by Somebody Else',
  },
  {
    seen: now - 600,
    station,
    title: 'Supercalifragilisticexpialidocioussupercalifragilistic',
    artist: 'Unbrokenlongartistnamethatcannotwrapanywhereatall',
  },
  { seen: now - 900, station, title: 'No artist named' },
  { seen: now - 86_400 * 12, station, title: 'From a while back', artist: 'The Hollow Pines' },
];

/** A station wearing the Christmas tree (#34): the sample sets carry no badge, so put one on. */
export function WithTree({ children }: { children: ReactNode }) {
  const set = sampleSet('house');
  for (const st of set.now.stations) {
    if (st.slot === 2) {
      st.badges = [
        {
          id: 'christmas',
          name: 'Christmas music',
          reason: '10 of the last 10 songs were Christmas music',
        },
      ];
    }
  }
  return <OnAirSample set={set}>{children}</OnAirSample>;
}

export default defineBench({
  title: 'last 10',
  states: [
    { name: 'The playing station', render: () => <OnPaper /> },
    { name: 'Another station (slot 7)', render: () => <OnPaper slot="7" /> },
    { name: 'Nothing playing, no slot', sample: 'stopped', render: () => <OnPaper /> },
    { name: 'A feed that is down (slot 10)', sample: 'down', render: () => <OnPaper slot="10" /> },
    { name: 'YouTube Music not connected', sample: 'no-youtube', render: () => <OnPaper /> },
    {
      name: 'Shows instead of songs',
      render: () => (
        <Scene slot={12} past={shows}>
          <OnPaper slot="12" />
        </Scene>
      ),
    },
    {
      name: 'Long names',
      render: () => (
        <Scene slot={4} past={longNames}>
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Nothing logged yet',
      render: () => (
        <Scene slot={4} past={() => []}>
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Loading',
      render: () => (
        <Scene slot={4} past="never">
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Failed to load',
      render: () => (
        <Scene slot={4} past="fail">
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Could not refresh',
      render: () => (
        <Scene slot={4} past="fail" old>
          <OnPaper />
        </Scene>
      ),
    },
    { name: 'No station on that key', render: () => <OnPaper slot="99" /> },
    {
      name: 'Christmas tree: the reason stands in the hint\u2019s place (slot 2)',
      render: () => (
        <WithTree>
          <OnPaper slot="2" />
        </WithTree>
      ),
    },
  ],
});
