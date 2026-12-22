import { useEffect, useState } from 'react';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  OnAirSample,
  type SampleSet,
  sampleSet,
} from '../../api';
import { defineBench } from '../../bench/types';
import { Paper, PaperRow } from '../../theme';
import BottomKeys, { type KeyedSong, SaveButton, ShareButton } from './index';

/** The `house` set, with the leader on another station: slot 12 is on a programme. */
export function programmeSet(): SampleSet {
  const set = sampleSet('house');
  const on = set.now.stations.find((s) => s.kind === 'programme' && s.slot === 12);
  const leader = set.now.devices?.find((d) => d.leader);
  if (on && leader) Object.assign(leader, { slot: on.slot, title: on.title ?? '', artist: '' });
  return set;
}

/** The `house` set, with the song on now already in the saved list. */
export function savedSet(): SampleSet {
  const set = sampleSet('house');
  const slot = set.now.devices?.find((d) => d.leader)?.slot;
  const on = set.now.stations.find((s) => s.slot === slot);
  const first = set.saved.items[0];
  if (on?.title && first) {
    set.saved.items.unshift({
      ...first,
      id: 'sample-on-now',
      station: on.name,
      title: on.title,
      artist: on.artist ?? '',
      playlist_status: 'added',
    });
  }
  return set;
}

/** The public site with this phone playing The Current: four keys, and no Save. */
function publicSet(): SampleSet {
  const set = sampleSet('hosted');
  set.phone = { slot: 4, status: 'playing' };
  return set;
}

// Made once: `OnAirSample` starts a new store whenever it is handed a different set.
const PUBLIC = publicSet();
const PROGRAMME = programmeSet();
const SAVED = savedSet();

/** A `house` store whose save is never answered, so the key stays on SAVING. */
function savingStore() {
  const server = createSampleServer({ set: 'house' });
  const store = createStore({
    client: createClient({
      fetch: (input, init) =>
        input.endsWith('/api/save') ? new Promise(() => {}) : server.fetch(input, init),
      writeTimeout: 2 ** 31 - 1,
    }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
    seed: server.seed(),
  });
  const { playing, actions } = store.getSnapshot();
  if (playing?.title) {
    void actions.save({ station: playing.name, title: playing.title, artist: playing.artist });
  }
  return store;
}

function Saving() {
  const [store] = useState(savingStore);
  useEffect(() => () => store.destroy(), [store]);
  return (
    <OnAirProvider store={store}>
      <BottomKeys />
    </OnAirProvider>
  );
}

const ROWS: KeyedSong[] = [
  { station: 'The Current', title: 'Right Back to It', artist: 'Waxahatchee' },
  // in the sample sets' saved list, so its heart is filled
  { station: 'KUTX 98.9', title: 'Night Bus to Marfa', artist: 'Dolores Vance' },
  { station: 'WUNC 91.5', title: 'Here & Now', kind: 'programme' },
];

function Rows() {
  return (
    <Paper title="Row size">
      {ROWS.map((song) => (
        <PaperRow key={song.title} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0 }}>{song.title}</span>
          <SaveButton size="row" song={song} />
          <ShareButton size="row" song={song} />
        </PaperRow>
      ))}
    </Paper>
  );
}

export default defineBench({
  title: 'bottom keys',
  states: [
    { name: 'A song playing', sample: 'house', render: () => <BottomKeys /> },
    { name: 'On this phone', sample: 'phone', render: () => <BottomKeys /> },
    {
      name: 'A programme',
      sample: 'house',
      render: () => (
        <OnAirSample set={PROGRAMME}>
          <BottomKeys />
        </OnAirSample>
      ),
    },
    {
      name: 'Already saved',
      sample: 'house',
      render: () => (
        <OnAirSample set={SAVED}>
          <BottomKeys />
        </OnAirSample>
      ),
    },
    { name: 'Saving', sample: 'house', render: () => <Saving /> },
    { name: 'Nothing playing (Stop faded)', sample: 'stopped', render: () => <BottomKeys /> },
    { name: 'No speakers are on', sample: 'no-speakers', render: () => <BottomKeys /> },
    { name: 'No YouTube Music yet', sample: 'no-youtube', render: () => <BottomKeys /> },
    {
      name: 'On the public site',
      render: () => (
        <OnAirSample set={PUBLIC}>
          <BottomKeys />
        </OnAirSample>
      ),
    },
    { name: 'On the public site, nothing playing', sample: 'hosted', render: () => <BottomKeys /> },
    { name: 'Row size, on paper', sample: 'house', render: () => <Rows /> },
    { name: 'Row size, on the public site', sample: 'hosted', render: () => <Rows /> },
  ],
});
