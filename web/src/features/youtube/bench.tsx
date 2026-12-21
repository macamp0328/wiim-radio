import { OnAirSample, type SampleSet, sampleSet } from '../../api';
import { defineBench } from '../../bench/types';
import { ScreenFrame } from '../../theme';
import YouTube, { type YouTubeProps } from './index';
import type { PageAddress } from './signin';

const ON_THE_MAC: PageAddress = {
  protocol: 'http:',
  hostname: 'localhost',
  host: 'localhost:8377',
};
const ON_A_PHONE: PageAddress = { protocol: 'http:', hostname: 'onair.local', host: 'onair.local' };

/** The house with its YouTube sign-in expired (no sample set of the data layer has this). */
function expiredHouse(): SampleSet {
  const set = sampleSet('house');
  const was = set.now.youtube;
  if (was) set.now.youtube = { ...was, connected: false, auth_expired: true };
  return set;
}
const EXPIRED = expiredHouse();

/** The screen as the shell frames it (the frame is the shell's; drawn here to look at). */
function Screen(props: YouTubeProps) {
  return (
    <ScreenFrame title="YouTube Music" backHref="#/more" backLabel="Back to More">
      <YouTube address={ON_THE_MAC} go={() => {}} {...props} />
    </ScreenFrame>
  );
}

export default defineBench({
  title: 'youtube',
  states: [
    { name: 'Connected', sample: 'house', render: () => <Screen /> },
    { name: 'Not connected', sample: 'no-youtube', render: () => <Screen /> },
    {
      name: 'Sign-in expired',
      sample: 'house',
      render: () => (
        <OnAirSample set={EXPIRED}>
          <Screen />
        </OnAirSample>
      ),
    },
    {
      name: 'Saving',
      sample: 'no-youtube',
      render: () => <Screen start={{ kind: 'saving' }} />,
    },
    {
      name: 'Save failed',
      sample: 'no-youtube',
      render: () => (
        <Screen
          start={{ kind: 'answer', message: 'Dashboard server not reachable', failed: true }}
        />
      ),
    },
    {
      name: 'Opened from a device that cannot sign in',
      sample: 'house',
      render: () => <Screen address={ON_A_PHONE} />,
    },
    { name: 'Hosted site', sample: 'hosted', render: () => <Screen /> },
  ],
});
