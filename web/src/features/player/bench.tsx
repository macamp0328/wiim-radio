import { useEffect, useRef } from 'react';
import {
  createSampleAudio,
  OnAirSample,
  type PhoneState,
  type SampleSetName,
  sampleSet,
  useOnAir,
} from '../../api';
import { defineBench } from '../../bench/types';
import { Key } from '../../theme';
import Player from './index';

/**
 * The engine layer has no box of its own, so this shows what it does: what the phone is doing and
 * the retry key it raises, with a Play key to start a stream on the pretend speaker.
 */
function Harness({ slot }: { slot: number }) {
  const { phone, stations, actions } = useOnAir();
  const started = useRef(false);
  const station = stations.find((s) => s.slot === phone.slot);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void actions.play(slot);
  }, [actions, slot]);
  return (
    <div style={{ position: 'relative', minHeight: 240, padding: 12 }}>
      <p style={{ margin: '0 0 12px', font: '400 18px var(--font-label)' }}>
        PHONE: {phone.status.toUpperCase()}
        {station ? ` (${station.name})` : ''}
      </p>
      <div style={{ display: 'flex', gap: 10 }}>
        <Key depth="low" onClick={() => void actions.play(slot)}>
          Play
        </Key>
        <Key depth="low" tone="red" onClick={() => void actions.stop()}>
          Stop
        </Key>
      </div>
      <Player />
    </div>
  );
}

function engine(set: SampleSetName, start: 'play' | 'hold' | 'fail', { play = true } = {}) {
  // A state of its own wraps itself so each has its own pretend speaker.
  return () => (
    <OnAirSample set={set} audio={createSampleAudio({ start })}>
      {play ? <Harness slot={15} /> : <Player />}
    </OnAirSample>
  );
}

// What the phone shows when the stream is gone, set up as it stands rather than played out.
function held(phone: PhoneState, abroad = false) {
  const sample = sampleSet('phone');
  const set = { ...sample, phone, now: { ...sample.now, abroad } };
  return () => (
    <OnAirSample set={set}>
      <div style={{ position: 'relative', height: 420 }}>
        <Player />
      </div>
    </OnAirSample>
  );
}

export default defineBench({
  title: 'player',
  states: [
    { name: 'Player loading', sample: 'hosted', render: engine('hosted', 'hold') },
    { name: 'Player playing', sample: 'hosted', render: engine('hosted', 'play') },
    {
      name: 'Player failed (Try again)',
      sample: 'hosted',
      render: engine('hosted', 'fail'),
    },
    {
      name: 'Signal lost, trying again (a joke)',
      sample: 'phone',
      render: held({ slot: 3, status: 'loading', lost: true }),
    },
    {
      name: 'Signal lost for good (a VPN?)',
      sample: 'phone',
      render: held({ slot: 3, status: 'error', lost: true, spent: true }),
    },
    {
      name: 'Signal lost, no dial number (no joke)',
      sample: 'phone',
      render: held({ slot: 10, status: 'loading', lost: true }),
    },
    {
      name: 'Not reaching you: it never sounded',
      sample: 'phone',
      render: held({ slot: 3, status: 'error', lost: true, unheard: true }),
    },
    {
      name: 'Abroad, signal lost, trying again (no joke)',
      sample: 'phone',
      render: held({ slot: 3, status: 'loading', lost: true }, true),
    },
    {
      name: 'Player stopped',
      sample: 'hosted',
      render: engine('hosted', 'play', { play: false }),
    },
  ],
});
