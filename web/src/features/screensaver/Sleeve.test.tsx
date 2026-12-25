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
import { FIRST_MS, TURN_EVERY_MS } from './Sleeve';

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

it('shows the map first, then the cover and the map in turn', async () => {
  show(withArt(ART));
  expect(img()).toHaveAttribute('src', ART);
  expect(img()).toHaveAttribute('referrerpolicy', 'no-referrer');
  await loads();
  await wait(FIRST_MS - 100);
  expect(up()).toBe(false);
  await wait(200);
  expect(up()).toBe(true);
  expect(stage()).toHaveAttribute('inert');
  await wait(TURN_EVERY_MS);
  expect(up()).toBe(false);
  expect(stage()).not.toHaveAttribute('inert');
  await wait(TURN_EVERY_MS);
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
  await wait(FIRST_MS + TURN_EVERY_MS / 2);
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

it.each([
  ['while the map shows', TURN_EVERY_MS],
  ['while the cover is up', 0],
])("never sends off the next song's cover before its turn: a new song %s", async (_, more) => {
  const next = withArt('https://covers.example/two.jpg');
  for (const st of next.now.stations) if (st.slot === 7) st.title = 'The next one';
  const ui = (set: SampleSet) => (
    <OnAirSample set={set}>
      <Screensaver />
    </OnAirSample>
  );
  const { rerender } = render(ui(withArt(ART)));
  const sent = () => document.querySelector('.saver-orbit')?.hasAttribute('data-seen');
  await loads();
  expect(sent()).toBe(false);
  await wait(FIRST_MS + 100);
  await wait(more);
  expect(up()).toBe(more === 0);
  expect(sent()).toBe(true);
  rerender(ui(next));
  await wait(100);
  expect(img()).toHaveAttribute('src', 'https://covers.example/two.jpg');
  expect(stage()).toHaveAttribute('data-cover', 'down');
  expect(sent()).toBe(false);
  await loads();
  await wait(FIRST_MS + 100);
  expect(up()).toBe(true);
  expect(sent()).toBe(true);
});

it('goes back to the map when the station stops', async () => {
  const { store } = show(withArt(ART));
  await loads();
  await wait(FIRST_MS + 100);
  expect(up()).toBe(true);
  await act(() => store.getSnapshot().actions.stop());
  await wait(5000);
  expect(up()).toBe(false);
  expect(img()).toBeNull();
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
  await wait(FIRST_MS + TURN_EVERY_MS + 50);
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
