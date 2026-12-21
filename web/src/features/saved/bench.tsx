// Saved songs in each of its states. Most are a named sample set; the ones the sets do not hold (a
// sync error, an expired sign-in, a sync that never answers...) start from a set and change it.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  OnAirSample,
  type SampleSet,
  type SavedSong,
  sampleSet,
} from '../../api';
import { defineBench } from '../../bench/types';
import { ScreenFrame } from '../../theme';
import Saved from './index';

/** The screen in the shell's own frame, as it is at #/saved. */
function Framed() {
  return (
    <div className="saved-bench">
      <ScreenFrame title="Saved songs" backHref="#/more" backLabel="Back to More">
        <Saved />
      </ScreenFrame>
    </div>
  );
}

const song = (
  n: number,
  title: string,
  artist: string,
  station: string,
  status: SavedSong['playlist_status'],
  savedAt: number,
  more: Partial<SavedSong> = {},
): SavedSong => ({
  id: `bench-${n}`,
  saved_at: savedAt,
  station,
  title,
  artist,
  album: '',
  video_id: status === 'added' ? `SAMPLE${n}` : '',
  url: '',
  music_url: '',
  playlist_status: status,
  playlist_item_id: status === 'added' ? `item${n}` : '',
  error: '',
  ...more,
});

/** `house` with its saved list replaced, and the YouTube status changed if asked. */
function withSaved(
  items: (now: number) => SavedSong[],
  youtube: Partial<SampleSet['saved']['youtube']> = {},
): SampleSet {
  const set = sampleSet('house');
  const list = items(set.now.now);
  set.saved.items = list;
  set.saved.pending = list.filter((i) => ['pending', 'error'].includes(i.playlist_status)).length;
  const status = { ...set.saved.youtube, ...youtube };
  set.saved.youtube = status;
  set.now.youtube = status;
  set.now.saved_count = list.length;
  return set;
}

const DAY = 86_400;

const everyBadge = () =>
  withSaved(
    (now) => [
      song(1, 'Night Bus to Marfa', 'Dolores Vance', 'KUTX 98.9', 'pending', now - 3600),
      song(2, 'Hold the Light', 'The Velvet Cartographers', 'KEXP 90.3', 'added', now - DAY),
      song(3, 'Studio 1A session', 'a local band', 'KUTX 98.9', 'no_match', now - DAY * 2),
      song(4, 'Gold Hour', 'Teodoro Lim', 'WBGO 88.3', 'error', now - DAY * 3, {
        error: 'YouTube said: try again later',
      }),
      song(
        5,
        'A Very Long Song Title That Goes On Well Past the Width of the Page',
        'An Orchestra With a Very Long Name Indeed',
        'The Current',
        'added',
        now - DAY * 30,
      ),
    ],
    { playlist_url: 'https://music.youtube.com/playlist?list=SAMPLEPLAYLIST' },
  );

const longList = () =>
  withSaved((now) =>
    Array.from({ length: 40 }, (_, i) =>
      song(
        i + 1,
        `Sample song number ${i + 1}`,
        'The Sample Players',
        ['KUTX 98.9', 'KEXP 90.3', 'WBGO 88.3'][i % 3] ?? 'KUTX 98.9',
        i % 5 === 0 ? 'pending' : 'added',
        now - i * 20_000,
      ),
    ),
  );

/** What the pretend server says instead, for one request. `undefined` leaves it to the sample. */
type Answer = (method: string, path: string) => Promise<Response> | undefined;

const never = new Promise<Response>(() => {});

/**
 * A store on `house` whose server answers some requests differently. Unseeded, it starts with
 * nothing and asks, as a page that has just opened does.
 */
function Scene({
  answer,
  seeded = true,
  children,
}: {
  answer: Answer;
  seeded?: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() => {
    const server = createSampleServer({ set: 'house' });
    return createStore({
      client: createClient({
        fetch: (input, init) => answer(init?.method ?? 'GET', input) ?? server.fetch(input, init),
      }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      ...(seeded ? { seed: server.seed() } : {}),
    });
  });
  useEffect(() => () => store.destroy(), [store]);
  return <OnAirProvider store={store}>{children}</OnAirProvider>;
}

/** Press the Sync key once, as a person would, so the state after it can be seen. */
function PressSync({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (pressed.current) return;
    pressed.current = true;
    box.current?.querySelector<HTMLButtonElement>('[data-action="sync"]')?.click();
  }, []);
  return <div ref={box}>{children}</div>;
}

/** A changed sample set, made once so the provider is not rebuilt on every draw. */
function Made({ make }: { make: () => SampleSet }) {
  const [set] = useState(make);
  return (
    <OnAirSample set={set}>
      <Framed />
    </OnAirSample>
  );
}

export default defineBench({
  title: 'saved',
  states: [
    { name: 'Synced and waiting', sample: 'house', render: () => <Framed /> },
    { name: 'Every badge, with a playlist link', render: () => <Made make={everyBadge} /> },
    { name: 'Empty', render: () => <Made make={() => withSaved(() => [])} /> },
    { name: 'Long list', render: () => <Made make={longList} /> },
    {
      name: 'Syncing',
      render: () => (
        <Scene answer={(method) => (method === 'POST' ? never : undefined)}>
          <PressSync>
            <Framed />
          </PressSync>
        </Scene>
      ),
    },
    {
      name: 'Sync failed',
      render: () => (
        <Scene
          answer={(method) =>
            method === 'POST'
              ? Promise.resolve(
                  new Response(
                    JSON.stringify({ ok: false, error: 'YouTube is over its limit for today' }),
                  ),
                )
              : undefined
          }
        >
          <PressSync>
            <Framed />
          </PressSync>
        </Scene>
      ),
    },
    { name: 'YouTube Music not connected', sample: 'no-youtube', render: () => <Framed /> },
    {
      name: 'Sign-in expired',
      render: () => (
        <Made
          make={() => {
            const set = everyBadge();
            const status = { ...set.saved.youtube, connected: false, auth_expired: true };
            set.saved.youtube = status;
            set.now.youtube = status;
            return set;
          }}
        />
      ),
    },
    {
      name: 'Loading',
      render: () => (
        <Scene seeded={false} answer={() => never}>
          <Framed />
        </Scene>
      ),
    },
    {
      name: 'Failed to load',
      render: () => (
        <Scene
          seeded={false}
          answer={(_, path) =>
            path === '/api/saved' ? Promise.reject(new TypeError('offline')) : undefined
          }
        >
          <Framed />
        </Scene>
      ),
    },
  ],
});
