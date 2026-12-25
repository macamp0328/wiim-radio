// Last 10 in each of its states, on a copy of the shell's sheet. Most states are a named sample set;
// the ones the sets do not hold (a news station's shows, a list that would not load...) answer
// the history request themselves.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  type HistoryEntry,
  OnAirProvider,
  useOnAir,
} from '../../api';
import { defineBench } from '../../bench/types';
import { Sheet } from '../../theme';
import { StationKey } from '../keys/StationKey';
import Last10 from './index';
import { songLines } from './lines';
import { type SheetParts, Slip } from './slip';

/** The sheet as the shell draws it round the feature, with a close key that does nothing. */
function OnPaper({ slot, about }: { slot?: string; about?: boolean }) {
  return (
    <div className="sheet last10-bench">
      <span className="sheet-close" aria-hidden="true">
        X
      </span>
      <div className="sheet-body">
        <div data-slot="last10">
          <Last10 slot={slot} about={about} />
        </div>
      </div>
    </div>
  );
}

/** The paper on its way out of a key, standing still `v` ms after the hold is done (film.ts). */
function Film({ v, sheet = false }: { v: number; sheet?: boolean }) {
  const { stations, history } = useOnAir();
  const room = useRef<HTMLDivElement>(null);
  const parts = useRef<SheetParts>(null);
  const three = stations.slice(9, 12); // the middle one has songs to write on the paper
  const [, station] = three;
  const lines = useRef<string[]>([]);
  lines.current = songLines(station, station ? history[station.slot]?.data?.entries : undefined);
  useLayoutEffect(() => {
    const key = room.current?.querySelectorAll<HTMLElement>('.stkey')[1];
    if (!key || !room.current) return;
    const slip = new Slip(key, undefined, lines.current, room.current);
    slip.freeze(v, parts.current ?? undefined);
    return () => slip.end();
  }, [v]);
  return (
    <div className="last10-film" ref={room}>
      <div className="keys-tray">
        <ul className="keys-grid">
          {three.map((st) => (
            <li key={st.slot} className="keys-cell">
              <StationKey station={st} onTune={() => {}} onLast10={() => {}} />
            </li>
          ))}
        </ul>
      </div>
      {sheet ? (
        <Sheet label="Last 10" onClose={() => {}} leaving parts={parts}>
          <Last10 slot={String(station?.slot)} />
        </Sheet>
      ) : null}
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

export default defineBench({
  title: 'last 10',
  states: [
    { name: 'The playing station', render: () => <OnPaper /> },
    { name: 'Another station (slot 11)', render: () => <OnPaper slot="11" /> },
    { name: 'A station with a story', render: () => <OnPaper slot="2" /> },
    { name: 'The paper turned over to the story', render: () => <OnPaper slot="4" about /> },
    { name: 'On the public site', sample: 'hosted', render: () => <OnPaper slot="7" /> },
    { name: 'Nothing playing, no slot', sample: 'stopped', render: () => <OnPaper /> },
    { name: 'A feed that is down (slot 12)', sample: 'down', render: () => <OnPaper slot="12" /> },
    { name: 'YouTube Music not connected', sample: 'no-youtube', render: () => <OnPaper /> },
    {
      name: 'Shows instead of songs',
      render: () => (
        <Scene slot={9} past={shows}>
          <OnPaper slot="9" />
        </Scene>
      ),
    },
    {
      name: 'Long names',
      render: () => (
        <Scene slot={7} past={longNames}>
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Nothing logged yet',
      render: () => (
        <Scene slot={7} past={() => []}>
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Loading',
      render: () => (
        <Scene slot={7} past="never">
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Failed to load',
      render: () => (
        <Scene slot={7} past="fail">
          <OnPaper />
        </Scene>
      ),
    },
    {
      name: 'Could not refresh',
      render: () => (
        <Scene slot={7} past="fail" old>
          <OnPaper />
        </Scene>
      ),
    },
    { name: 'No station on that key', render: () => <OnPaper slot="99" /> },
    { name: 'The paper: half way through the hold', render: () => <Film v={-250} /> },
    { name: 'The paper: the hold is done', render: () => <Film v={0} /> },
    { name: 'The paper: rolling up', render: () => <Film v={230} sheet /> },
    { name: 'The paper: in the air', render: () => <Film v={360} sheet /> },
    { name: 'The paper: unrolling', render: () => <Film v={540} sheet /> },
  ],
});
