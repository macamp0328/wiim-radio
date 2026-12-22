import { OnAirSample, type SampleSet, sampleSet } from '../../api';
import { defineBench } from '../../bench/types';
import Strip from './index';

/** The slot the house plays, by the leader streamer. */
function playingSlot(set: SampleSet, slot: number): SampleSet {
  for (const d of set.now.devices ?? []) {
    if (d.leader) d.slot = slot;
  }
  return set;
}

// Sets built once, because a provider that is handed a new object each time starts a new store.
/** A song the feed gives no start or length for (most scrapers). */
const noTiming = (() => {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 4);
  if (st) {
    delete st.started;
    delete st.duration;
  }
  return set;
})();

/** The Current, playing a long song: the title has the width, the artist keeps its own line. */
function longSong(title: string, artist: string): SampleSet {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 4);
  if (st) {
    st.title = title;
    st.artist = artist;
  }
  return set;
}
const longA = longSong('Cumbia espantamuertos', 'Sonido Gallo Negro');
const longB = longSong('It Serves You Right to Suffer (The Avener rework)', 'John Lee Hooker');

/** A real listener count, which is the only kind the strip draws. */
const counted = (() => {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 4);
  if (st) st.listeners = 7;
  return set;
})();

/** The playing station's feed failed lately: its last good answer, with no bar. */
const stale = (() => {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 4);
  if (st) st.stale = true;
  return set;
})();

/** A programme name where the song would be (WXPN, slot 5). */
const programme = playingSlot(sampleSet('house'), 5);

export default defineBench({
  title: 'strip',
  states: [
    { name: 'A song with progress (house)', sample: 'house', render: () => <Strip /> },
    { name: 'On this phone', sample: 'phone', render: () => <Strip /> },
    {
      name: 'A long song (Cumbia espantamuertos)',
      render: () => (
        <OnAirSample set={longA}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'A longer song (Hooker, rework)',
      render: () => (
        <OnAirSample set={longB}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'A real listener count',
      render: () => (
        <OnAirSample set={counted}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'A song with no timing',
      render: () => (
        <OnAirSample set={noTiming}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'A programme',
      render: () => (
        <OnAirSample set={programme}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'Feed is late',
      render: () => (
        <OnAirSample set={stale}>
          <Strip />
        </OnAirSample>
      ),
    },
    { name: 'Switching (tuning in)', sample: 'switching', render: () => <Strip /> },
    { name: 'Stopped (folded)', sample: 'stopped', render: () => <Strip /> },
    { name: 'No speakers are on', sample: 'no-speakers', render: () => <Strip /> },
  ],
});
