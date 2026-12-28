import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import Knobs from './index';

// The screen as the shell frames it on a phone.
const screen = () => (
  <div style={{ height: 780 }}>
    <ScreenFrame title={SCREENS.knobs.title}>
      <Knobs />
    </ScreenFrame>
  </div>
);

export default defineBench({
  title: 'knobs',
  states: [
    { name: 'Playing', sample: 'house', render: screen },
    { name: 'Stopped', sample: 'stopped', render: screen },
    { name: 'On the phone', sample: 'phone', render: screen },
    { name: 'No speakers', sample: 'no-speakers', render: screen },
  ],
});
