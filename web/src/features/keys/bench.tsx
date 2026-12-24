import type { CSSProperties, ReactNode } from 'react';
import { OnAirSample, sampleSet } from '../../api';
import { defineBench } from '../../bench/types';
import Keys from './index';
import type { KeySize } from './size';

/** The tray as the deck gives it: a box of a set height, the tray filling it and scrolling inside. */
function Deck({ children, height }: { children: ReactNode; height: number }) {
  return (
    <div
      style={
        {
          display: 'flex',
          flexDirection: 'column',
          height,
          minHeight: 0,
          '--tray-h': `${height - 6}px`, // the shell says it on the deck
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

const tray = (height = 640, size: KeySize = 'small') => (
  <Deck height={height}>
    <Keys size={size} />
  </Deck>
);

/** The sample sets carry no badge, so put the tree (#34) on the keys that test it. */
function trees(pick: (name: string, slot: number) => boolean) {
  const set = sampleSet('house');
  for (const st of set.now.stations) {
    if (pick(st.name, st.slot)) {
      st.badges = [
        {
          id: 'christmas',
          name: 'Christmas music',
          reason: '7 of the last 10 songs were Christmas music',
        },
      ];
    }
  }
  return set;
}

/** The slot the sample house is playing. */
const playingSlot = () => sampleSet('house').now.devices?.find((d) => d.leader)?.slot;

export default defineBench({
  title: 'keys',
  states: [
    {
      name: 'Bigger keys: the dial, at the station that plays',
      sample: 'house',
      render: () => tray(560, 'big'),
    },
    {
      name: 'Bigger keys, stopped: the first station at the needle',
      sample: 'stopped',
      render: () => tray(560, 'big'),
    },
    {
      name: 'Bigger keys: trees, listener numbers and late feeds',
      render: () => {
        const set = trees(() => true);
        set.now.stations.forEach((st, i) => {
          st.listeners = i % 2 ? 128 : 7;
          st.stale = i % 3 === 0;
        });
        return <OnAirSample set={set}>{tray(560, 'big')}</OnAirSample>;
      },
    },
    { name: 'House: every station, one latched', sample: 'house', render: () => tray() },
    {
      name: 'Padded: 18 stations, the next row peeks',
      sample: 'padded',
      render: () => tray(),
    },
    { name: 'Stopped: no key is down', sample: 'stopped', render: () => tray() },
    {
      name: 'Switching: tap another key for the busy toast',
      sample: 'switching',
      render: () => tray(),
    },
    {
      name: 'Listener numbers from the server: the bubble shows on the keys that have one',
      render: () => {
        // The sample sets carry no real listener count (#98), so give four stations one here.
        const set = sampleSet('house');
        set.now.stations.slice(0, 4).forEach((st, i) => {
          st.listeners = [1, 7, 12, 128][i];
        });
        return <OnAirSample set={set}>{tray()}</OnAirSample>;
      },
    },
    {
      name: 'Christmas tree: long names (The Current, 104.5 Dave FM), top row and left column, beside listener numbers',
      render: () => {
        const set = trees((name, slot) => /Current|Dave/.test(name) || slot <= 3);
        set.now.stations.slice(0, 4).forEach((st, i) => {
          st.listeners = [1, 7, 12, 128][i];
        });
        return <OnAirSample set={set}>{tray()}</OnAirSample>;
      },
    },
    {
      name: 'Christmas tree on the playing key: it goes down with the key',
      render: () => (
        <OnAirSample set={trees((_, slot) => slot === playingSlot())}>{tray()}</OnAirSample>
      ),
    },
    { name: 'Stale: two feeds are late', sample: 'stale', render: () => tray() },
    { name: 'Down: one feed unavailable', sample: 'down', render: () => tray() },
    {
      name: 'One text alone in the song box has all of its lines, in every row',
      render: () => {
        // The words of onair/nowplaying.py (NOTHING); a long song with no artist, and a late one.
        const set = sampleSet('padded');
        for (const st of set.now.stations) {
          st.title = undefined;
          st.artist = undefined;
          st.show = undefined;
          st.kind = undefined;
          st.note = 'Nothing reported right now';
        }
        const song = { note: undefined, title: 'Everybody Wants to Rule the World Tonight' };
        Object.assign(set.now.stations[1] ?? {}, song);
        Object.assign(set.now.stations[2] ?? {}, song, { stale: true });
        return <OnAirSample set={set}>{tray()}</OnAirSample>;
      },
    },
    {
      name: 'Programme: a show name over the feed\u2019s own line (WXPN), or alone (WUNC)',
      sample: 'house',
      render: () => tray(400),
    },
  ],
});
