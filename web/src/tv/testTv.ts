// The TV's page without its screen, for the tests of this folder: the real desk and the real store,
// on the sample server, with a pretend speaker and a pretend line.
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  type PhoneAudio,
  type SampleAudio,
} from '../api';
import type { TvState } from '../api/castMessages';
import { BASE_NOW } from '../api/fixtures/sets';
import { createDesk } from './desk';
import { createSampleLink } from './link';

interface Station {
  name: string;
  url: string;
}

export interface TestTvOptions {
  audio?: PhoneAudio;
  sound?: 'play' | 'hold' | 'fail';
  onTell?: (state: TvState, to?: string) => void;
  /** Changes the lineup the server answers with. */
  lineup?: (stations: Station[]) => Station[];
  /** What the server does. */
  server?: 'up' | 'down' | 'locked';
}

export function testTv(options: TestTvOptions = {}) {
  const now = { server: options.server ?? 'up', lineup: options.lineup ?? ((s: Station[]) => s) };
  const sample = createSampleServer({ set: 'hosted', clock: () => BASE_NOW });
  const audio = options.audio ?? createSampleAudio({ start: options.sound });
  const store = createStore({
    client: createClient({
      fetch: async (input, init) => {
        if (now.server === 'down') throw new TypeError('no way there');
        if (now.server === 'locked') {
          return Response.json({ ok: false, locked: true }, { status: 401 });
        }
        const answer = await sample.fetch(input, init);
        if (!String(input).startsWith('/api/now')) return answer;
        const body = await answer.json();
        return Response.json({ ...body, stations: now.lineup(body.stations) });
      },
    }),
    audio,
    storage: null,
    tabs: null,
    reloaded: true,
    clock: () => BASE_NOW,
  });
  const link = createSampleLink(options.onTell);
  const desk = createDesk({ store, link });
  return {
    now,
    store,
    link,
    desk,
    audio: audio as SampleAudio,
    /** What the TV said last. */
    said: () => link.told.at(-1)?.state as TvState,
    say: (message: unknown, from = 'p1') => link.emit({ type: 'message', from, message }),
    phones: (count: number) => link.emit({ type: 'phones', count }),
    close() {
      desk.destroy();
      store.destroy();
    },
  };
}
export type TestTv = ReturnType<typeof testTv>;
