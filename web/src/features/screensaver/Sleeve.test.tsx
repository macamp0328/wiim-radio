// The song's cover takes turns with the map (Sleeve.tsx): when it comes and goes, and what a press or a
// key does meanwhile.
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  createSampleStore,
  OnAirProvider,
  OnAirSample,
  type SampleSet,
  sampleSet,
} from '../../api';
import Screensaver from './index';
import { AGAIN_MS, FIRST_MS, NEXT_MS, SET_MS, UP_MS } from './Sleeve';

const ART = 'https://covers.example/one.jpg';
const BIG = 'https://covers.example/one-big.jpg';

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/');
});
afterEach(() => vi.useRealTimers());

function withArt(art?: string, art_large?: string): SampleSet {
  const set = sampleSet('house');
  for (const st of set.now.stations) if (st.slot === 7) Object.assign(st, { art, art_large });
  return set;
}

function show(set: SampleSet, ui = <Screensaver />) {
  const made = createSampleStore({ set });
  render(<OnAirProvider store={made.store}>{ui}</OnAirProvider>);
  return made;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const stage = () => document.querySelector('.saver-stage') as HTMLElement;
const img = () => document.querySelector<HTMLImageElement>('.saver-sleeve img');
const up = () => stage().dataset.cover === 'up';
const loads = (size = 500) =>
  act(async () => {
    const el = img() as HTMLImageElement;
    Object.defineProperty(el, 'naturalWidth', { configurable: true, value: size });
    Object.defineProperty(el, 'naturalHeight', { configurable: true, value: size });
    fireEvent.load(el);
  });

it('shows the map first, the cover for a while, and in a long song the cover again', async () => {
  show(withArt(ART));
  expect(img()).toHaveAttribute('src', ART);
  expect(img()).toHaveAttribute('referrerpolicy', 'no-referrer');
  await loads();
  await wait(FIRST_MS - 100);
  expect(up()).toBe(false);
  await wait(200);
  expect(up()).toBe(true);
  expect(stage()).toHaveAttribute('inert');
  await wait(UP_MS);
  expect(up()).toBe(false);
  expect(stage()).not.toHaveAttribute('inert');
  await wait(AGAIN_MS - 1000);
  expect(up()).toBe(false);
  await wait(1000);
  expect(up()).toBe(true);
});

it('does the same on a TV', async () => {
  const set = withArt(ART);
  show(set, <Screensaver tv={{ station: null }} />);
  await loads();
  await wait(FIRST_MS + 100);
  expect(up()).toBe(true);
});

it.each([
  ['none is given', undefined, 0],
  ['its picture has not come', ART, 0],
  ['its picture is a thumbnail', ART, 64],
])('keeps the map when %s', async (_, art, size) => {
  show(withArt(art));
  if (!art) expect(img()).toBeNull();
  if (size) await loads(size);
  await wait(FIRST_MS + UP_MS);
  expect(up()).toBe(false);
});

it("asks for the feed's own cover when the larger copy is not there, and gives up after that", async () => {
  show(withArt(ART, BIG));
  expect(img()).toHaveAttribute('src', BIG);
  await act(async () => void fireEvent.error(img() as HTMLImageElement));
  expect(img()).toHaveAttribute('src', ART);
  await act(async () => void fireEvent.error(img() as HTMLImageElement));
  expect(img()).toBeNull();
});

const ways = () =>
  [...document.querySelectorAll<HTMLElement>('.saver-orbit')].map((el) => [
    el.querySelector('img')?.getAttribute('src'),
    el.dataset.way,
  ]);

it.each([
  ['while the map shows', UP_MS],
  ['while the cover is up', 0],
])(
  'brings the next song in by its cover, once the last has gone: a new song %s',
  async (_, more) => {
    const TWO = 'https://covers.example/two.jpg';
    const next = withArt(TWO);
    for (const st of next.now.stations) if (st.slot === 7) st.title = 'The next one';
    const ui = (set: SampleSet) => (
      <OnAirSample set={set}>
        <Screensaver />
      </OnAirSample>
    );
    const { rerender } = render(ui(withArt(ART)));
    await loads();
    expect(ways()).toEqual([[ART, 'waiting']]);
    await wait(FIRST_MS + 100);
    expect(ways()).toEqual([[ART, 'up']]);
    if (more) {
      await wait(more);
      expect(ways()).toEqual([[ART, 'down']]);
      await wait(SET_MS + 100);
      expect(ways()).toEqual([[ART, 'waiting']]);
    }
    const old = img();
    rerender(ui(next));
    await wait(100);
    // the old one goes, in the same picture, and the new one waits out of sight
    expect(ways()).toEqual(
      more
        ? [[TWO, 'waiting']]
        : [
            [ART, 'down'],
            [TWO, 'waiting'],
          ],
    );
    if (!more) expect(img()).toBe(old);
    await act(async () => {
      const el = [...document.querySelectorAll<HTMLImageElement>('.saver-sleeve img')].at(-1);
      for (const side of ['naturalWidth', 'naturalHeight'])
        Object.defineProperty(el, side, { configurable: true, value: 500 });
      fireEvent.load(el as HTMLImageElement);
    });
    await wait(NEXT_MS + 100);
    expect(ways()).toEqual([[TWO, 'up']]);
  },
);

it('gives the map its time again on coming back from a station without covers', async () => {
  const other = withArt();
  for (const device of other.now.devices ?? []) if (device.slot === 7) device.slot = 1;
  const ui = (set: SampleSet) => (
    <OnAirSample set={set}>
      <Screensaver />
    </OnAirSample>
  );
  const { rerender } = render(ui(withArt(ART)));
  await loads();
  await wait(FIRST_MS + 100);
  expect(up()).toBe(true);
  rerender(ui(other));
  await wait(SET_MS + 100);
  expect(document.querySelector('[data-face="1"]')).toHaveAttribute('data-state', 'playing');
  expect(img()).toBeNull();
  rerender(ui(withArt(ART)));
  await wait(100);
  await loads();
  await wait(FIRST_MS - 1000);
  expect(up()).toBe(false);
  await wait(1000);
  expect(up()).toBe(true);
});

it('goes back to the map when the station stops', async () => {
  const { store } = show(withArt(ART));
  await loads();
  await wait(FIRST_MS + 100);
  expect(up()).toBe(true);
  await act(() => store.getSnapshot().actions.stop());
  await wait(5000);
  expect(up()).toBe(false);
  expect(img()).toBeNull(); // it has gone down, too
});

it.each(['Tab', 'ArrowRight'])(
  '%s brings the map back at once, with a face in focus',
  async (key) => {
    show(withArt(ART));
    await loads();
    await wait(FIRST_MS + 100);
    fireEvent.keyDown(document.body, { key });
    expect(up()).toBe(false);
    expect(document.activeElement).toHaveAttribute('data-face');
    await wait(FIRST_MS + 100);
    expect(up()).toBe(false); // the map stays while somebody is among the faces
  },
);

it('takes no press on a face that has only just come back', async () => {
  const { server } = show(withArt(ART));
  await loads();
  await wait(FIRST_MS + 10);
  await wait(UP_MS);
  expect(up()).toBe(false);
  const face = document.querySelector('[data-face="1"]') as HTMLElement;
  const press = () => {
    fireEvent.pointerDown(face);
    fireEvent.pointerUp(face);
    fireEvent.click(face, { detail: 1 });
  };
  const plays = () => server.calls.filter((c) => c.startsWith('POST')).length;
  press();
  expect(plays()).toBe(0);
  await wait(1_000);
  await act(async () => press());
  expect(plays()).toBe(1);
});

it('under "reduce motion" the cover is there at once, and takes a press as soon as it has been seen', async () => {
  const { server } = show(withArt(ART), <Screensaver still />);
  await loads();
  await wait(FIRST_MS + 10);
  await wait(UP_MS);
  expect(up()).toBe(false);
  await wait(450);
  const face = document.querySelector('[data-face="1"]') as HTMLElement;
  await act(async () => {
    fireEvent.pointerDown(face);
    fireEvent.pointerUp(face);
    fireEvent.click(face, { detail: 1 });
  });
  expect(server.calls.filter((c) => c.startsWith('POST'))).toHaveLength(1);
});

it('lays no shadow of the moon on a cover that hung there before it rose', async () => {
  const { store } = createSampleStore({ set: withArt(ART) });
  const at = (when: string, held = true) => (
    <OnAirProvider store={store}>
      <Screensaver preview pace={{ held, at: Date.parse(when) }} />
    </OnAirProvider>
  );
  const day = '2026-08-24T18:00:00-04:00';
  const night = '2026-08-28T01:00:00-04:00';
  const { rerender, unmount } = render(at(day));
  await loads();
  expect(up()).toBe(true);
  rerender(at(night));
  expect(document.querySelector('.saver-moon')).toBeNull();
  unmount();
  render(at(night)); // the same night, to a cover that has yet to come
  expect(document.querySelector('.saver-moon')).not.toBeNull();
});
