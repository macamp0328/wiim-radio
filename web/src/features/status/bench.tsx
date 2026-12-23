import { useState } from 'react';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  type Fetch,
  OnAirProvider,
  sampleSet,
  useOnAir,
} from '../../api';
import { defineBench } from '../../bench/types';
import { ScreenFrame } from '../../theme';
import { YouTubeMusic } from './About';
import { Feeds } from './Feeds';
import Status from './index';
import { type HeldKey, Streamers } from './Streamers';

/** The streamer with presets behind in the `needs-look` set. */
const BEHIND = sampleSet('needs-look').now.devices?.find((d) => d.presets?.behind)?.ip;

/** The screen as the shell frames it at #/status. */
function Framed() {
  return (
    <ScreenFrame title="Status" backHref="#/more" backLabel="Back to More">
      <Status />
    </ScreenFrame>
  );
}

/** One block of the screen by itself, so the state that differs is what you look at. */
function Block({
  part,
  held,
  open,
}: {
  part: 'streamers' | 'feeds' | 'youtube';
  held?: HeldKey;
  open?: readonly string[];
}) {
  const { status } = useOnAir();
  const d = status.data;
  if (!d) return null;
  return (
    <div className="status">
      {part === 'streamers' ? <Streamers status={d} held={held} /> : null}
      {part === 'feeds' ? <Feeds status={d} initialOpen={open} /> : null}
      {part === 'youtube' ? <YouTubeMusic status={d} /> : null}
    </div>
  );
}

/** A server whose status never comes, or comes as no answer at all. Everything else answers. */
function Unanswered({ fails, set = 'house' }: { fails?: boolean; set?: 'house' | 'hosted' }) {
  const [store] = useState(() => {
    const server = createSampleServer({ set });
    const fetch: Fetch = (input, init) => {
      if (input !== '/api/status') return server.fetch(input, init);
      return fails ? Promise.reject(new TypeError('sample: no answer')) : new Promise(() => {});
    };
    return createStore({
      client: createClient({ fetch }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
  });
  return (
    <OnAirProvider store={store}>
      <Framed />
    </OnAirProvider>
  );
}

export default defineBench({
  title: 'status',
  states: [
    { name: 'All well, the whole screen', sample: 'house', render: () => <Framed /> },
    { name: 'A Mini off', sample: 'mini-off', render: () => <Block part="streamers" /> },
    {
      name: 'Needs a look, Bring up to date idle',
      sample: 'needs-look',
      render: () => <Block part="streamers" />,
    },
    {
      name: 'Bring up to date, armed',
      sample: 'needs-look',
      render: () => <Block part="streamers" held={{ armed: BEHIND }} />,
    },
    {
      name: 'Bring up to date, writing',
      sample: 'needs-look',
      render: () => <Block part="streamers" held={{ writing: BEHIND }} />,
    },
    {
      name: 'A feed down',
      sample: 'down',
      render: () => <Block part="feeds" open={['WNCU 90.7']} />,
    },
    {
      name: 'Stale feeds',
      sample: 'stale',
      render: () => <Block part="feeds" open={['WXPN 88.5']} />,
    },
    { name: 'Eighteen stations', sample: 'padded', render: () => <Block part="feeds" /> },
    { name: 'No YouTube Music', sample: 'no-youtube', render: () => <Block part="youtube" /> },
    { name: 'Loading', render: () => <Unanswered /> },
    { name: 'Failed to load', render: () => <Unanswered fails /> },
    { name: 'On the public site', sample: 'hosted', render: () => <Framed /> },
    {
      name: 'On the public site, a feed opened',
      sample: 'hosted',
      render: () => <Block part="feeds" open={['WNCU 90.7']} />,
    },
    { name: 'On the public site, failed to load', render: () => <Unanswered fails set="hosted" /> },
  ],
});
