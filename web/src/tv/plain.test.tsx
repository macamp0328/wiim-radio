// The plain card a TV shows when it cannot show the screensaver (#482).
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ScreensaverProps } from '../features/screensaver';
import { DRIFT_MS } from '../features/screensaver/timers';
import { plainColour } from '../theme/station';
import { Tv } from './Tv';
import { type TestTv, testTv } from './testTv';

// The screensaver and the card, which a test can make fail to draw.
const broken = vi.hoisted(() => ({ now: false, card: false }));
vi.mock('../features/screensaver/PlainCard', async (original) => {
  const real = await original<typeof import('../features/screensaver/PlainCard')>();
  return {
    ...real,
    PlainCard: (props: Parameters<typeof real.PlainCard>[0]) => {
      if (broken.card) throw new TypeError('the card too');
      return <real.PlainCard {...props} />;
    },
  };
});
vi.mock('../features/screensaver', async (original) => {
  const real = await original<typeof import('../features/screensaver')>();
  return {
    ...real,
    default: (props: ScreensaverProps) => {
      // What a second generation Chromecast said.
      if (broken.now) throw new TypeError('i.at is not a function');
      return <real.default {...props} />;
    },
  };
});

let tv: TestTv;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const want = (n: number, name: string | null) =>
  act(async () => tv.say({ type: 'want', v: 1, client: 'a', n, name }));
const one = (selector: string) => document.querySelector(selector);
const title = () => one('.plain-title')?.textContent;
const station = () => one('.plain-station')?.textContent;
const playing = () => tv.store.getSnapshot().playing;

beforeEach(() => {
  vi.useFakeTimers();
  tv = testTv();
  broken.now = broken.card = false;
});
afterEach(() => {
  tv.close();
  vi.useRealTimers();
});

it('shows station, song and cover, and follows both as they change', async () => {
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  await wait(100);
  expect(title()).toBe('Nothing on air');
  expect(screen.getByText('Pick a station on your phone')).toBeInTheDocument();
  expect(one('.saver')).toBeNull();
  expect(one('.plain-picture')).toBeNull();

  await want(1, 'KEXP 90.3');
  await wait(5000);
  expect(station()).toBe('KEXP 90.3');
  expect(title()).toBe(playing()?.title);
  expect(one('.plain-artist')?.textContent).toBe(playing()?.artist);
  expect(one('.plain-logo')).not.toBeNull();

  const next = tv.store.getSnapshot().stations.find((s) => s.name !== 'KEXP 90.3' && s.title);
  await want(2, next?.name ?? '');
  await wait(5000);
  expect(station()).toBe(next?.name);
  expect(title()).toBe(playing()?.title);

  await want(3, null);
  await wait(5000);
  expect(title()).toBe('Nothing on air');
  expect(one('.plain-station')).toBeNull();
});

it('shows the next song of a station, and its cover', async () => {
  tv.close();
  let turn = 0;
  tv = testTv({
    lineup: (stations) =>
      stations.map((s) => ({
        ...s,
        title: `Song ${turn}`,
        artist: `Band ${turn}`,
        note: '',
        art: `https://example.com/${turn}.jpg`,
        art_large: `https://example.com/${turn}-large.jpg`,
      })),
  });
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  await wait(5000);
  const cover = () => one('.plain-cover') as HTMLImageElement | null;
  expect(title()).toBe('Song 0');
  expect(cover()?.src).toBe('https://example.com/0-large.jpg');
  turn = 1;
  await wait(60_000);
  expect(title()).toBe('Song 1');
  expect(one('.plain-artist')?.textContent).toBe('Band 1');
  expect(cover()?.src).toBe('https://example.com/1-large.jpg');
  // The larger copy is not there: the feed's own. And when that is not either, the logo is seen.
  await act(async () => cover()?.dispatchEvent(new Event('error')));
  expect(cover()?.src).toBe('https://example.com/1.jpg');
  await act(async () => cover()?.dispatchEvent(new Event('error')));
  expect(cover()?.hidden).toBe(true);
});

it('says how a station with no sound is, and shows no song for it', async () => {
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  await wait(5000);
  await act(async () => tv.audio.emit('paused'));
  expect(title()).toBe('Paused');
  expect(station()).toBe('KEXP 90.3');
  expect(one('.plain-artist')).toBeNull();
  expect(one('.plain-cover')).toBeNull();
});

it('steps as the screensaver does, so a TV left on it does not burn it in', async () => {
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  const page = () => (one('.plain-page') as HTMLElement).style.transform;
  const before = page();
  await wait(DRIFT_MS);
  expect(page()).not.toBe(before);
});

it('takes the place of a screensaver that could not be drawn, and the sound goes on', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const faults: string[] = [];
  render(<Tv store={tv.store} desk={tv.desk} onFault={(what) => faults.push(what)} />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  await wait(5000);
  expect(one('.saver')).not.toBeNull();
  const asked = tv.audio.log.length;

  broken.now = true;
  await want(2, 'KEXP 90.3');
  await wait(60_000);
  expect(one('.saver')).toBeNull();
  expect(station()).toBe('KEXP 90.3');
  expect(title()).toBe(playing()?.title);
  expect(faults).toEqual(['i.at is not a function']);
  // Nothing was asked of the speaker but what the phone asked for.
  expect(tv.audio.log.slice(asked).filter((c) => !c.startsWith('play '))).toEqual([]);
  expect(tv.said().status).toBe('playing');

  await want(3, null);
  await wait(5000);
  expect(title()).toBe('Nothing on air');
});

it('never leaves the screen empty, also when the card cannot be drawn either', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  broken.now = broken.card = true;
  const faults: string[] = [];
  render(<Tv store={tv.store} desk={tv.desk} onFault={(what) => faults.push(what)} />);
  await wait(100);
  expect(one('.plain-bare')?.textContent).toBe('On Air');
  await want(1, 'KEXP 90.3');
  await wait(5000);
  expect(one('.plain-bare')?.textContent).toBe('KEXP 90.3');
  expect(faults.sort()).toEqual(['i.at is not a function', 'the card too']);
});

it('works with the newer things a browser may lack taken away', async () => {
  const saved = [
    [Array.prototype, 'at'],
    [String.prototype, 'at'],
    [Object, 'hasOwn'],
    [window, 'structuredClone'],
  ].map(([on, name]) => ({
    on: on as object,
    name: name as string,
    was: Object.getOwnPropertyDescriptor(on as object, name as string),
  }));
  // The pretend server copies with structuredClone, so that one goes once it has answered.
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  await wait(5000);
  // The test runner lives in this same world and needs these too: all it sends its main process asks
  // Object.hasOwn, also from a timer of its own, which comes due when the Mac is busy (#517). So
  // nothing else may get a turn before they are back: no await in here, only the plain act and clock.
  try {
    for (const { on, name } of saved) Reflect.deleteProperty(on, name);
    act(() => {
      tv.say({ type: 'want', v: 1, client: 'a', n: 2, name: null });
      vi.advanceTimersByTime(100);
    });
  } finally {
    for (const { on, name, was } of saved) if (was) Object.defineProperty(on, name, was);
  }
  expect(title()).toBe('Nothing on air');
});

it('wears the colour of the station in words any browser knows', async () => {
  render(<Tv store={tv.store} desk={tv.desk} plain />);
  await wait(100);
  const look = tv.store.getSnapshot().stations[0]?.look;
  if (!look) throw new Error('the sample station has no look');
  expect(plainColour(look)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  expect(plainColour({ ...look, white: true })).toBe('#fff');
  expect(plainColour(null)).toBeUndefined();
});
