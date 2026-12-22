import { useEffect, useRef } from 'react';
import {
  createSampleAudio,
  type Mode,
  OnAirSample,
  type PhoneState,
  type SampleSetName,
  sampleSet,
  useOnAir,
} from '../../api';
import { defineBench } from '../../bench/types';
import { Key } from '../../theme';
import Player, { PlayerSwitch } from './index';

// The switch sits in a header-sized strip, as in screen A.
function Header({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 12px' }}>
      {children}
    </div>
  );
}

/**
 * The engine layer has no box of its own, so this shows what it does: what the phone is doing and
 * the retry key it raises, with a Play key to start a stream on the pretend speaker.
 */
function Harness({ mode, slot }: { mode: Mode; slot: number }) {
  const { phone, stations, actions } = useOnAir();
  const started = useRef(false);
  const station = stations.find((s) => s.slot === phone.slot);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    actions.setMode(mode);
    // The hosted set has no streamers, so it is This phone already.
    void actions.play(slot);
  }, [actions, mode, slot]);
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

function engine(
  set: SampleSetName,
  start: 'play' | 'hold' | 'fail',
  mode: Mode,
  { play = true } = {},
) {
  // A state of its own wraps itself so each has its own pretend speaker.
  return () => (
    <OnAirSample set={set} audio={createSampleAudio({ start })}>
      {play ? <Harness mode={mode} slot={5} /> : <Player />}
    </OnAirSample>
  );
}

// What the phone shows when a stream is held or gone, set up as it stands rather than played out.
function held(phone: PhoneState) {
  const set = { ...sampleSet('phone'), phone };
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
    {
      name: 'Switch on House',
      sample: 'house',
      render: () => (
        <Header>
          <PlayerSwitch />
        </Header>
      ),
    },
    {
      name: 'Switch on This phone',
      sample: 'phone',
      render: () => (
        <Header>
          <PlayerSwitch />
        </Header>
      ),
    },
    {
      name: 'Switch not drawn (away from the house)',
      sample: 'hosted',
      render: () => (
        <Header>
          <PlayerSwitch />
          <span style={{ font: '400 16px var(--font-label)' }}>
            (nothing here: only This phone exists)
          </span>
        </Header>
      ),
    },
    { name: 'Player loading', sample: 'hosted', render: engine('hosted', 'hold', 'phone') },
    { name: 'Player playing', sample: 'hosted', render: engine('hosted', 'play', 'phone') },
    {
      name: 'Player failed (Try again)',
      sample: 'hosted',
      render: engine('hosted', 'fail', 'phone'),
    },
    { name: 'Paused', sample: 'phone', render: held({ slot: 2, status: 'paused' }) },
    {
      name: 'Signal lost, trying again',
      sample: 'phone',
      render: held({ slot: 2, status: 'loading', lost: true }),
    },
    {
      name: 'Signal lost',
      sample: 'phone',
      render: held({ slot: 2, status: 'error', lost: true }),
    },
    {
      name: 'Signal lost, no dial number (no joke)',
      sample: 'phone',
      render: held({ slot: 3, status: 'error', lost: true }),
    },
    {
      name: 'Player stopped',
      sample: 'hosted',
      render: engine('hosted', 'play', 'phone', { play: false }),
    },
  ],
});
