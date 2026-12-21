import { defineBench } from '../../bench/types';
import { SCREENS } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import More, { MoreKey } from './index';

// The screen as the shell frames it on a phone, so the bench shows screen F whole.
const screen = () => (
  <div style={{ height: 844 }}>
    <ScreenFrame title={SCREENS.more.title} aside={SCREENS.more.aside}>
      <More />
    </ScreenFrame>
  </div>
);

export default defineBench({
  title: 'more',
  states: [
    {
      name: 'The key',
      sample: 'house',
      render: () => (
        <div style={{ display: 'inline-block' }}>
          <MoreKey />
        </div>
      ),
    },
    { name: 'In the house', sample: 'house', render: screen },
    { name: 'A Mini off', sample: 'mini-off', render: screen },
    { name: 'A streamer needs a look', sample: 'needs-look', render: screen },
    { name: 'Without YouTube', sample: 'no-youtube', render: screen },
    { name: 'Away from the house', sample: 'hosted', render: screen },
  ],
});
