import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import { ScreenFrame } from '../../theme';
import MapScreen from './index';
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
} from './samples';

/** The map as the shell frames it at #/map, in a room of a set size. */
function Framed({ width, height = 790 }: { width?: number; height?: number }) {
  return (
    <div style={{ height, width, maxWidth: '100%' }}>
      <ScreenFrame title="Signal map" aside="Tap a station to tune">
        <MapScreen />
      </ScreenFrame>
    </div>
  );
}

const map: ReactNode = <Framed />;

export default defineBench({
  title: 'map',
  states: [
    { name: 'Playing', sample: 'house', render: () => map },
    { name: 'A tall phone', sample: 'house', render: () => <Framed height={915} /> },
    { name: 'Eighteen stations', sample: 'padded', render: () => map },
    { name: 'Stopped', sample: 'stopped', render: () => map },
    { name: 'Tuning: the route draws', sample: 'switching', render: () => map },
    { name: 'This phone', sample: 'phone', render: () => map },
    { name: 'No place for the listener', sample: 'no-place', render: () => map },
    {
      name: "The listener on a station's pin",
      render: () => <WithSet make={() => listenerAt(ON_A_PIN, 1)}>{map}</WithSet>,
    },
    {
      name: 'The listener off the map (a VPN)',
      render: () => <WithSet make={() => listenerAt(FAR_OFF)}>{map}</WithSet>,
    },
    {
      name: 'Listener numbers, with Santa hats',
      render: () => <WithSet make={() => listening(christmas())}>{map}</WithSet>,
    },
    {
      name: 'Santa hats on every station',
      render: () => <WithSet make={() => christmas()}>{map}</WithSet>,
    },
    {
      name: 'Santa hats on a few stations',
      render: () => <WithSet make={() => christmas(A_FEW)}>{map}</WithSet>,
    },
    {
      name: 'A station that never came',
      render: () => <WithSet make={() => gone(NEVER_CAME)}>{map}</WithSet>,
    },
    {
      name: 'Signal lost, trying again',
      render: () => <WithSet make={() => gone(DROPPED)}>{map}</WithSet>,
    },
    { name: 'A small phone', sample: 'padded', render: () => <Framed width={320} /> },
    { name: 'A wide side panel', sample: 'padded', width: 'fit', render: () => <Framed /> },
  ],
});
