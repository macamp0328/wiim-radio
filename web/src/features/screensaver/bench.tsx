import type { ReactNode } from 'react';
import { type Place, sampleSet, useOnAir } from '../../api';
import { defineBench } from '../../bench/types';
import {
  A_FEW,
  christmas,
  DROPPED,
  FAR_OFF,
  gone,
  listenerAt,
  listening,
  NEVER_CAME,
  ON_A_PIN,
  WithSet,
} from '../map/samples';
import madeUp from '../strip/bench-cover.svg?no-inline';
import { FaceSheet } from './faces/FaceSheet';
import Screensaver, { type ScreensaverProps } from './index';

/** The screensaver fills its window, so here it fills a box the size of one. */
function Room({
  width,
  height = 844,
  still,
  pace,
}: {
  width?: number;
  height?: number;
  still?: boolean;
  pace?: ScreensaverProps['pace'];
}) {
  return (
    <div
      style={{
        width,
        maxWidth: width ? undefined : '100%',
        height,
        // Holds the fixed picture inside this box, and takes back the bench frame's padding.
        transform: 'translateZ(0)',
        margin: '-10px -12px -18px',
      }}
    >
      {/* preview: the bench keeps its own keys, taps and screen timeout */}
      <Screensaver preview still={still} pace={pace} />
    </div>
  );
}

/** What a TV shows while a phone casts to it (#334). The words are src/tv/words.ts's. */
function OnTv({
  title,
  hint,
  held,
  pace,
}: {
  title?: string;
  hint?: string;
  held?: boolean;
  pace?: ScreensaverProps['pace'];
}) {
  const { stations, playing } = useOnAir();
  const station = held ? (stations[0] ?? null) : playing;
  return (
    <div style={{ height: 664, transform: 'translateZ(0)', margin: '-10px -12px -18px' }}>
      <Screensaver preview tv={{ station, title, hint }} pace={pace} />
    </div>
  );
}

/** A song with a cover: a made-up one, not a real record. */
const covered = (listener?: Place) => {
  const set = sampleSet('house');
  if (listener) set.now.listener = listener;
  for (const st of set.now.stations)
    if (st.slot === 7) st.art = new URL(madeUp, document.baseURI).href;
  return set;
};

/** Where a winter has snow. */
const SNOWY = { lat: 41.5, lon: -81.7, city: 'Sampleton' };

/** Moments with another sky each, for the sample's listener. */
const SKIES = [
  ['on a spring morning', '2026-04-18T07:10:00-04:00'],
  ['at noon in summer', '2026-06-21T13:30:00-04:00'],
  ['on an autumn evening', '2026-10-20T18:20:00-04:00'],
  ['on a winter night', '2026-12-20T21:00:00-05:00'],
  ['on a night with no moon', '2026-12-08T22:00:00-05:00'],
] as const;

const phone: ReactNode = <Room />;

export default defineBench({
  title: 'screensaver',
  states: [
    { name: 'Playing', sample: 'house', render: () => phone },
    { name: 'Eighteen stations', sample: 'padded', render: () => phone },
    { name: 'Stopped', sample: 'stopped', render: () => phone },
    { name: 'Tuning in', sample: 'switching', render: () => phone },
    { name: 'This phone', sample: 'phone', render: () => phone },
    { name: 'No place for the listener', sample: 'no-place', render: () => phone },
    {
      name: "The listener on a station's pin",
      render: () => <WithSet make={() => listenerAt(ON_A_PIN, 1)}>{phone}</WithSet>,
    },
    {
      name: 'The listener off the map (a VPN)',
      render: () => <WithSet make={() => listenerAt(FAR_OFF)}>{phone}</WithSet>,
    },
    {
      name: 'Listener numbers, with Santa hats',
      render: () => <WithSet make={() => listening(christmas())}>{phone}</WithSet>,
    },
    {
      name: 'Santa hats on every station',
      render: () => <WithSet make={() => christmas()}>{phone}</WithSet>,
    },
    {
      name: 'Santa hats on a few stations',
      render: () => <WithSet make={() => christmas(A_FEW)}>{phone}</WithSet>,
    },
    {
      name: 'A station that never came',
      render: () => <WithSet make={() => gone(NEVER_CAME)}>{phone}</WithSet>,
    },
    {
      name: 'Signal lost, trying again',
      render: () => <WithSet make={() => gone(DROPPED)}>{phone}</WithSet>,
    },
    { name: 'Faces at rest', sample: 'house', width: 'wide', render: () => <FaceSheet /> },
    { name: 'Faces singing', sample: 'house', width: 'wide', render: () => <FaceSheet singing /> },
    {
      name: 'Faces of new stations',
      sample: 'house',
      width: 'wide',
      render: () => <FaceSheet newcomers />,
    },
    {
      name: 'Faces with Santa hats and numbers',
      sample: 'house',
      width: 'wide',
      render: () => <FaceSheet hats />,
    },
    { name: 'Reduce motion', sample: 'house', render: () => <Room still /> },
    { name: 'A short phone', sample: 'padded', render: () => <Room height={640} /> },
    { name: 'Wide', sample: 'padded', width: 'wide', render: () => <Room height={820} /> },
    {
      name: 'The cover, in its turn',
      render: () => (
        <WithSet make={() => covered()}>
          <Room pace={{ held: true }} />
        </WithSet>
      ),
    },
    {
      name: 'The cover, wide',
      width: 'wide',
      render: () => (
        <WithSet make={() => covered()}>
          <Room height={820} pace={{ held: true }} />
        </WithSet>
      ),
    },
    {
      name: 'The cover on a TV',
      width: 'wide',
      render: () => (
        <WithSet make={() => covered()}>
          <OnTv pace={{ held: true }} />
        </WithSet>
      ),
    },
    ...SKIES.map(([name, when]) => ({
      name: `The change ${name}`,
      width: 'wide' as const,
      render: () => (
        <WithSet make={() => covered(SNOWY)}>
          <Room
            height={820}
            pace={{ first: 1500, stays: 5000, again: 4000, at: Date.parse(when) }}
          />
        </WithSet>
      ),
    })),
    { name: 'On a TV', sample: 'phone', width: 'wide', render: () => <OnTv /> },
    {
      name: 'On a TV, silent',
      sample: 'stopped',
      width: 'wide',
      render: () => <OnTv title="Nothing on air" hint="Pick a station on your phone" />,
    },
    {
      name: 'On a TV, a station that would not start',
      sample: 'stopped',
      width: 'wide',
      render: () => <OnTv held title="KEXP would not start" hint="Pick another on your phone" />,
    },
  ],
});
