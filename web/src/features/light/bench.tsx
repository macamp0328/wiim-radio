import { type ReactNode, useEffect } from 'react';
import { useOnAir } from '../../api';
import { defineBench } from '../../bench/types';
import Light from './index';

/** Presses a station's key on the sample, then draws the sign once that station plays. */
function TunedTo({ slot, children }: { slot: number; children: ReactNode }) {
  const { playing, actions } = useOnAir();
  // biome-ignore lint/correctness/useExhaustiveDependencies: press the key once, on the sample
  useEffect(() => {
    void actions.play(slot);
  }, [slot]);
  return playing?.slot === slot ? children : null;
}

/** This phone pointed at nothing: the house plays, but the page is set to This phone. */
function PhoneIdle({ children }: { children: ReactNode }) {
  const { mode, actions } = useOnAir();
  // biome-ignore lint/correctness/useExhaustiveDependencies: choose This phone once, on the sample
  useEffect(() => {
    actions.setMode('phone');
  }, []);
  return mode === 'phone' ? children : null;
}

/** This phone with its stream paused: the station is kept, and the sign goes out. */
function Paused({ children }: { children: ReactNode }) {
  const { phone, actions } = useOnAir();
  // biome-ignore lint/correctness/useExhaustiveDependencies: pause once, on the sample
  useEffect(() => {
    actions.pausePhone();
  }, []);
  return phone.status === 'paused' ? children : null;
}

export default defineBench({
  title: 'light',
  states: [
    { name: 'Lit: The Current, breathe 2.6 s', sample: 'house', render: () => <Light /> },
    { name: 'Lit: KEXP on this phone, beat 1.4 s', sample: 'phone', render: () => <Light /> },
    {
      name: 'Lit: KUTX, breathe 3.2 s',
      sample: 'house',
      render: () => (
        <TunedTo slot={1}>
          <Light />
        </TunedTo>
      ),
    },
    {
      name: 'Lit: KCRW, shimmer 5 s',
      sample: 'house',
      render: () => (
        <TunedTo slot={3}>
          <Light />
        </TunedTo>
      ),
    },
    {
      name: 'Lit: WWOZ, swing 1.7 s',
      sample: 'house',
      render: () => (
        <TunedTo slot={8}>
          <Light />
        </TunedTo>
      ),
    },
    {
      name: 'Lit: WQXR, swell 7 s',
      sample: 'house',
      render: () => (
        <TunedTo slot={11}>
          <Light />
        </TunedTo>
      ),
    },
    {
      name: 'Lit: WUNC, steady (no pulse)',
      sample: 'house',
      render: () => (
        <TunedTo slot={12}>
          <Light />
        </TunedTo>
      ),
    },
    { name: 'Warming: switching to WYEP', sample: 'switching', render: () => <Light /> },
    { name: 'Warming: forced by the prop', sample: 'house', render: () => <Light warming /> },
    { name: 'Dark: nothing playing', sample: 'stopped', render: () => <Light /> },
    {
      name: 'Dark: house plays, page on This phone',
      sample: 'house',
      render: () => (
        <PhoneIdle>
          <Light />
        </PhoneIdle>
      ),
    },
    {
      name: 'Dark: paused on this phone',
      sample: 'phone',
      render: () => (
        <Paused>
          <Light />
        </Paused>
      ),
    },
    { name: 'Reduced motion: lit, held still', sample: 'house', render: () => <Light still /> },
    {
      name: 'Reduced motion: warming, held still',
      sample: 'switching',
      render: () => <Light still />,
    },
  ],
});
