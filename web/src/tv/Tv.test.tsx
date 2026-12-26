import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TV_DRIFT } from '../features/screensaver/timers';
import { Tv } from './Tv';
import { type TestTv, testTv } from './testTv';

let tv: TestTv;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const want = (n: number, name: string | null) =>
  act(async () => tv.say({ type: 'want', v: 1, client: 'a', n, name }));
const title = () => document.querySelector('.saver-title')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  tv = testTv();
});
afterEach(() => {
  tv.close();
  vi.useRealTimers();
});

it('shows the screensaver with nothing to press, from loading to playing and back', async () => {
  render(<Tv store={tv.store} desk={tv.desk} />);
  expect(title()).toBe('Loading');
  await wait(100);
  expect(title()).toBe('Nothing on air');
  expect(screen.getByText('Pick a station on your phone')).toBeInTheDocument();
  expect(document.querySelector('.saver')).toHaveAttribute('inert');
  expect(document.querySelector('.saver-back')).toBeNull();
  await want(1, 'KEXP 90.3');
  await wait(5000);
  expect(document.querySelector('.saver-name')).toHaveTextContent('KEXP 90.3');
  expect(title()).toBe(tv.store.getSnapshot().playing?.title);
  expect(document.querySelector('.you')).toHaveAttribute('data-live', '3');
  await want(2, null);
  await wait(5000);
  expect(title()).toBe('Nothing on air');
  expect(document.querySelector('.saver-pill')).toBeNull();
});

it('keeps the station on the screen when it has no sound', async () => {
  render(<Tv store={tv.store} desk={tv.desk} />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  await wait(5000);
  await act(async () => tv.audio.emit('paused'));
  expect(title()).toBe('Paused');
  expect(document.querySelector('.saver-name')).toHaveTextContent('KEXP 90.3');
  expect(document.querySelector('.saver-hand')).toBeNull();
  expect(document.querySelector('.saver-spot[data-state="playing"]')).toBeNull();
});

it('keeps the picture through a hiccup, and says "Tuning in" when the phone asks again', async () => {
  tv.close();
  tv = testTv({ sound: 'hold' }); // a stream sounds when it is told to
  render(<Tv store={tv.store} desk={tv.desk} />);
  await wait(100);
  await want(1, 'KEXP 90.3');
  expect(title()).toBe('Tuning in');
  await act(async () => tv.audio.emit('playing'));
  await wait(5000);
  const song = tv.store.getSnapshot().playing?.title;
  expect(title()).toBe(song);
  // By itself: nobody chose anything.
  await act(async () => tv.audio.emit('waiting'));
  expect(title()).toBe(song);
  await act(async () => tv.audio.emit('playing'));
  await act(async () => tv.audio.emit('paused'));
  expect(title()).toBe('Paused');
  // The same station, picked again: that is an answer to a press.
  await want(2, 'KEXP 90.3');
  expect(title()).toBe('Tuning in');
});

it('a key on the TV remote goes nowhere', async () => {
  render(<Tv store={tv.store} desk={tv.desk} />);
  await wait(100);
  const before = window.location.href;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await wait(100);
  expect(window.location.href).toBe(before);
});

it('drifts, and never as far as the edge a TV may cut', () => {
  // A tenth of the smallest TV page, 960 by 540.
  for (const [x, y] of TV_DRIFT) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(54);
  expect(new Set(TV_DRIFT.map(String)).size).toBe(8);
});
