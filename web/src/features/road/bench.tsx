import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import RoadTrip from './index';
import { spotOf } from './places';

type Lat = [number, number];

/** The screen as the shell frames it, with the bike somewhere. */
function Framed({ at, width, height = 780 }: { at: Lat; width?: number; height?: number }) {
  return (
    <div style={{ height, width, maxWidth: '100%' }}>
      <ScreenFrame title={SCREENS.road.title} aside={SCREENS.road.aside}>
        <RoadTrip from={{ ...spotOf(...at), turn: -0.9 }} />
      </ScreenFrame>
    </div>
  );
}

const CHAPEL_HILL: Lat = [35.86, -78.98];
const home: ReactNode = <Framed at={CHAPEL_HILL} />;

export default defineBench({
  title: 'road',
  states: [
    { name: 'Three in reach', sample: 'hosted', render: () => home },
    { name: 'Nobody in reach', sample: 'hosted', render: () => <Framed at={[38.5, -98.5]} /> },
    {
      name: 'The one in reach plays',
      sample: 'house',
      render: () => <Framed at={[44.9, -93.2]} />,
    },
    { name: 'No speakers', sample: 'no-speakers', render: () => home },
    {
      name: 'A small phone',
      sample: 'hosted',
      render: () => <Framed at={CHAPEL_HILL} width={320} height={560} />,
    },
  ],
});
