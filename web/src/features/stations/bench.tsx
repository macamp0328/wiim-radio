import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import Stations from './index';

// The screen as the shell frames it, in a box the size of what it stands in.
const screen = (height: number, props: Parameters<typeof Stations>[0] = {}, width?: number) => (
  <div style={{ height, width }}>
    <ScreenFrame title={SCREENS.stations.title}>
      <Stations {...props} />
    </ScreenFrame>
  </div>
);

export default defineBench({
  title: 'stations',
  states: [
    { name: 'Upright, one playing', sample: 'phone', render: () => screen(780) },
    { name: "All of it, in the deck's order", sample: 'hosted', render: () => screen(2800) },
    {
      name: 'All of it, sorted by mood',
      sample: 'hosted',
      render: () => screen(3000, { grouped: true }),
    },
    { name: 'A story open', sample: 'hosted', render: () => screen(1900, { out: 'WFMU 91.1' }) },
    { name: 'On its side, in the column', sample: 'phone', render: () => screen(360, {}, 300) },
    { name: 'Wide, in the column', sample: 'house', render: () => screen(720, {}, 370) },
    { name: 'No speakers', sample: 'no-speakers', render: () => screen(780) },
  ],
});
