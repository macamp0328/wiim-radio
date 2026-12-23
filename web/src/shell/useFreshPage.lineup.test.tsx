// A page left open over a deploy that also changes the lineup: the station it plays keeps its sound
// (api/store.ts, #257), and the newer build is loaded only once it is quiet (#304).
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSampleStore, createStore, OnAirProvider } from '../api';
import { createSampleAudio } from '../api/audio';
import type { Client } from '../api/client';
import type { NowAnswer } from '../api/types';
import { ASK_EVERY_MS, buildOf, useFreshPage } from './useFreshPage';

const html = (script: string) =>
  `<!doctype html><script type="module" src="./assets/${script}"></script>`;
const OWN = buildOf(new DOMParser().parseFromString(html('index-old.js'), 'text/html'));
const reload = vi.fn();
let hidden = false;

function Page() {
  useFreshPage({ own: OWN, reload });
  return null;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const see = async (visible: boolean) => {
  hidden = !visible;
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(0);
};

/** The public site's page, playing the second key (KEXP) or nothing, over a change to `names`; left and come back to. */
async function across(names: string[], plays = true) {
  const seed = createSampleStore({ set: 'hosted' }).server.seed().now;
  const lineup = (of: string[]): NowAnswer => ({
    ...seed,
    stations: of.map((name, i) => {
      const st = seed.stations.find((s) => s.name === name);
      if (!st) throw new Error(`no ${name}`);
      return { ...st, slot: i + 1 };
    }),
  });
  let now = lineup(['KUTX 98.9', 'KEXP 90.3']);
  const audio = createSampleAudio();
  const client = { now: async () => ({ ok: true, data: now }) } as unknown as Client;
  const store = createStore({ client, audio, poll: false, storage: null });
  render(
    <OnAirProvider store={store}>
      <Page />
    </OnAirProvider>,
  );
  const { actions } = store.getSnapshot();
  await act(() => actions.refresh());
  if (plays) {
    await act(() => actions.play(2));
    act(() => audio.emit('playing'));
  }
  const played = audio.log.length;
  now = lineup(names);
  await act(() => actions.refresh());
  await see(false);
  await wait(ASK_EVERY_MS);
  await see(true);
  return { store, heard: audio.log.slice(played) };
}

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  reload.mockReset();
  vi.stubGlobal('fetch', async () => {
    return new Response(html('index-new.js'), { headers: { 'content-type': 'text/html' } });
  });
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('goes on playing a station that moved to another key, and is not loaded afresh', async () => {
  const { store, heard } = await across(['KUTX 98.9', 'WXPN 88.5', 'KEXP 90.3']);
  expect(store.getSnapshot().playing?.name).toBe('KEXP 90.3');
  expect(heard).toEqual([]);
  expect(reload).not.toHaveBeenCalled();
  act(() => store.getSnapshot().actions.stopPhone());
  await see(false);
  await wait(ASK_EVERY_MS);
  await see(true);
  expect(reload).toHaveBeenCalledOnce();
});

it('is loaded afresh when the station it played has left', async () => {
  const { store } = await across(['KUTX 98.9', 'WXPN 88.5']);
  expect(store.getSnapshot().phone.status).toBe('stopped');
  expect(reload).toHaveBeenCalledOnce();
});

it('is loaded afresh when nothing plays, with no word and no sound', async () => {
  const { store, heard } = await across(['KUTX 98.9', 'WXPN 88.5', 'KEXP 90.3'], false);
  expect(store.getSnapshot().toast).toBeNull();
  expect(heard).toEqual([]);
  expect(reload).toHaveBeenCalledOnce();
});
