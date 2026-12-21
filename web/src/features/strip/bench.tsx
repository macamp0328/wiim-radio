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
  ],
});
