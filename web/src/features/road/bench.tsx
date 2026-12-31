import { type ReactNode, useEffect } from 'react';
import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import RoadTrip from './index';
import { left } from './kept';
import { spotOf } from './places';

/** The screen as the shell frames it, with the car somewhere (else where it was left). */
function Framed({
  at,
  width,
  height = 780,
}: {
  at?: [number, number];
  width?: number;
  height?: number;
}) {
  if (at) left.car = { ...spotOf(...at), turn: -0.9 };
  useEffect(
    () => () => {
      left.car = null;
    },
    [],
  );
  return (
    <div style={{ height, width, maxWidth: '100%' }}>
      <ScreenFrame title={SCREENS.road.title} aside={SCREENS.road.aside}>
        <RoadTrip />
      </ScreenFrame>
    </div>
  );
}

const CHAPEL_HILL: [number, number] = [35.86, -78.98];
const home: ReactNode = <Framed at={CHAPEL_HILL} />;

export default defineBench({
  title: 'road',
  states: [
    { name: 'Three in reach', sample: 'hosted', render: () => home },
    { name: 'Nobody in reach', sample: 'hosted', render: () => <Framed at={[38.5, -98.5]} /> },
    {
      name: 'The one in reach plays',
      sample: 'house',
      render: () => <Framed at={[47.6, -122.3]} />,
    },
    { name: 'No speakers', sample: 'no-speakers', render: () => home },
    {
      name: 'A small phone',
      sample: 'hosted',
      render: () => <Framed at={CHAPEL_HILL} width={320} height={560} />,
    },
  ],
});
