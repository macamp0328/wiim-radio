import {
  CastSample,
  type CastSampleOptions,
  OnAirSample,
  type SampleSet,
  sampleSet,
} from '../../api';
import { defineBench } from '../../bench/types';
import madeUp from './bench-cover.svg?no-inline';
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
  const st = set.now.stations.find((s) => s.slot === 7);
  if (st) {
    delete st.started;
    delete st.duration;
  }
  return set;
})();

/** The Current, playing a long song: the title has the width, the artist keeps its own line. */
function longSong(title: string, artist: string): SampleSet {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 7);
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
  const st = set.now.stations.find((s) => s.slot === 7);
  if (st) st.listeners = 7;
  return set;
})();

/** The playing station's feed failed lately: its last good answer, with no bar. */
const stale = (() => {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 7);
  if (st) st.stale = true;
  return set;
})();

/** A programme name where the song would be (WXPN, slot 15). */
const programme = playingSlot(sampleSet('house'), 15);

/** This phone holding a station without a sound: the logo's square is Play. */
function paused(slot: number, change?: (st: SampleSet['now']['stations'][number]) => void) {
  const set = { ...sampleSet('phone'), phone: { slot, status: 'paused' as const } };
  const st = set.now.stations.find((s) => s.slot === slot);
  if (st) change?.(st);
  return set;
}
const pausedSong = paused(2);
const pausedNoTiming = paused(4, (st) => {
  delete st.started;
  delete st.duration;
});
const pausedProgramme = paused(15);

/** A song with a cover: a made-up one, not a real record. */
const covered = (() => {
  const set = sampleSet('house');
  const st = set.now.stations.find((s) => s.slot === 7);
  if (st) st.art = new URL(madeUp, document.baseURI).href;
  return set;
})();

/** The deck while a TV has the sound (#334). */
const onTv =
  (options: Partial<CastSampleOptions> = {}) =>
  () => (
    <CastSample phase="on" {...options}>
      <Strip />
    </CastSample>
  );

export default defineBench({
  title: 'strip',
  states: [
    { name: 'A song with progress (house)', sample: 'house', render: () => <Strip /> },
    {
      name: 'With a cover (tap it)',
      render: () => (
        <OnAirSample set={covered}>
          <Strip />
        </OnAirSample>
      ),
    },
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
    {
      name: 'Paused on this phone',
      render: () => (
        <OnAirSample set={pausedSong}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'Paused, no song times',
      render: () => (
        <OnAirSample set={pausedNoTiming}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'Paused, a programme',
      render: () => (
        <OnAirSample set={pausedProgramme}>
          <Strip />
        </OnAirSample>
      ),
    },
    {
      name: 'Paused, on the map (no Screensaver key)',
      render: () => (
        <OnAirSample set={pausedSong}>
          <Strip saverKey={false} />
        </OnAirSample>
      ),
    },
    { name: 'Switching (tuning in)', sample: 'switching', render: () => <Strip /> },
    { name: 'Stopped (folded)', sample: 'stopped', render: () => <Strip /> },
    { name: 'No speakers are on', sample: 'no-speakers', render: () => <Strip /> },
    { name: 'On a TV', sample: 'hosted', render: onTv() },
    {
      name: 'On a TV with a long name',
      sample: 'hosted',
      render: onTv({ tv: 'The big television in the living room', station: 'WFMU 91.1' }),
    },
    { name: 'On a TV, tuning', sample: 'hosted', render: onTv({ status: 'tuning' }) },
    { name: 'On a TV, paused', sample: 'hosted', render: onTv({ status: 'paused' }) },
    { name: 'On a TV, silent', sample: 'hosted', render: onTv({ status: 'silent' }) },
    { name: 'On a TV, it did not play', sample: 'hosted', render: onTv({ status: 'failed' }) },
    {
      name: 'Looking for the TV',
      sample: 'hosted',
      render: onTv({ phase: 'reconnecting' }),
    },
  ],
});
