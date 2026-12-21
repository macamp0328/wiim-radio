import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  type SampleSetName,
} from '../../api';
import { stubMedia } from '../../theme/testMedia';
import Keys from '../keys';
import Light from '../light';
import Strip from '../strip';
import TuningWatch, { LOCK_MS, SETTLE_MS, TUNE_MAX_MS, TUNE_MIN_MS } from './index';
import { overshoot, pipAt } from './TuningSweep';

/** How long the pretend house takes to switch. */
const SWITCH_MS = 3000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The light, the keys and the strip on one store, as the deck has them. */
function deck(
  set: SampleSetName = 'house',
  opts: { switchMs?: number; latencyMs?: number; playFails?: boolean } = {},
) {
  const server = createSampleServer({
    set,
    switchMs: opts.switchMs ?? SWITCH_MS,
    latencyMs: opts.latencyMs ?? 0,
  });
  const audio = createSampleAudio();
  const store = createStore({
    client: createClient({
      fetch: (input, init) =>
        opts.playFails && input.includes('/api/play/')
          ? Promise.resolve(
              new Response(JSON.stringify({ ok: false, error: 'BeatBaton did not answer' }), {
                status: 502,
              }),
            )
          : server.fetch(input, init),
    }),
    audio,
    storage: null,
    poll: false,
    initial: { mode: server.state.mode, phone: server.state.phone },
    seed: server.seed(),
  });
  render(
    <OnAirProvider store={store}>
      <Light />
      <Keys />
      <Strip />
      <TuningWatch />
    </OnAirProvider>,
  );
  return { store, server, audio };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const light = () => document.querySelector('.light') as HTMLElement;
const heard = () => light().querySelector('.visually-hidden')?.textContent;
const strip = () => screen.getByRole('region', { name: 'Now playing' });
const key = (slot: number) =>
  document.querySelector(`.stkey[data-station="${slot}"]`) as HTMLElement;
const dial = () => strip().querySelector('.tune') as HTMLElement | null;
const run = () => dial()?.querySelector('.tune-run') as HTMLElement;
const press = async (slot: number) => {
  fireEvent.click(key(slot));
  await pass(0);
};

describe('tuning: a house switch', () => {
  it('warms the light, sweeps the dial and rings the key for as long as the switch takes', async () => {
    deck();
    expect(dial()).toBeNull();
    await press(7);

    expect(light()).toHaveAttribute('data-tune', 'tuning');
    expect(light()).toHaveAttribute('data-state', 'warming');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
    expect(key(7)).toHaveAttribute('data-tune', 'tuning');
    expect(key(4)).not.toHaveAttribute('data-tune');
    // screen B: the old station's key pops up, and the others look as they always do
    expect(key(4)).toHaveAttribute('data-playing', 'false');
    expect(key(4)).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('.stkey[aria-disabled="true"]')).toHaveLength(0);
    expect(strip()).toHaveAttribute('data-state', 'tuning');
    expect(dial()).toHaveTextContent('Tuning the house to');
    expect(dial()).toHaveTextContent('WYEP 91.3');
    expect(dial()).toHaveTextContent('Gathering the streamers ...');
    // one pip for every station, the needle from the old one (The Current) to the new (WYEP)
    const pips = dial()?.querySelectorAll('.tune-pip') ?? [];
    expect(pips.length).toBe(document.querySelectorAll('.stkey').length);
    expect(run()).toHaveAttribute('data-from', String(pipAt(3, pips.length)));
    expect(run()).toHaveAttribute('data-to', String(pipAt(6, pips.length)));

    // well past the shortest, the switch is still underway: so is the motion
    await pass(SWITCH_MS - 500);
    expect(light()).toHaveAttribute('data-tune', 'tuning');
    expect(strip()).toHaveAttribute('data-state', 'tuning');

    await pass(500);
    expect(light()).toHaveAttribute('data-tune', 'locking');
    expect(light()).toHaveAttribute('data-state', 'lit');
    expect(heard()).toBe('On air: WYEP 91.3');
    expect(key(7)).toHaveAttribute('data-tune', 'locking');
    expect(strip()).toHaveAttribute('data-state', 'playing');
    expect(dial()).toHaveAttribute('data-phase', 'locking');

    await pass(LOCK_MS);
    expect(light()).not.toHaveAttribute('data-tune');
    expect(key(7)).not.toHaveAttribute('data-tune');
    expect(strip()).not.toHaveAttribute('data-tune');
    expect(dial()).toBeNull();
    expect(key(7)).toHaveAttribute('data-playing', 'true');
  });

  it('holds a switch that lands at once for the shortest, with no flash of the old station', async () => {
    deck('house', { switchMs: 0, latencyMs: 100 });
    await press(7);
    await pass(100); // the switch answered; the fresh "what is on" has not
    expect(key(4)).toHaveAttribute('data-playing', 'false');
    expect(key(7)).toHaveAttribute('data-tuning', 'true');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
    await pass(TUNE_MIN_MS - 101);
    expect(strip()).toHaveAttribute('data-state', 'tuning');
    await pass(2);
    expect(light()).toHaveAttribute('data-tune', 'locking');
    expect(key(7)).toHaveAttribute('data-playing', 'true');
  });

  it('after the longest, keeps the words and holds the picture still', async () => {
    deck('switching');
    await pass(TUNE_MAX_MS);
    expect(light()).toHaveAttribute('data-tune', 'waiting');
    expect(key(7)).toHaveAttribute('data-tune', 'waiting');
    expect(strip()).toHaveAttribute('data-tune', 'waiting');
    expect(dial()).toHaveAttribute('data-phase', 'waiting');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
  });

  it('ends at once on Stop, with no lock', async () => {
    const { store } = deck();
    await press(7);
    await act(async () => {
      void store.getSnapshot().actions.stop();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(light()).not.toHaveAttribute('data-tune');
    expect(light()).toHaveAttribute('data-state', 'dark');
    expect(dial()).toBeNull();
    await pass(TUNE_MIN_MS + SWITCH_MS);
    expect(light()).not.toHaveAttribute('data-tune');
  });
});

describe('tuning: a failure', () => {
  it('goes straight back to the old station, and the toast keeps the reason', async () => {
    const { store } = deck('house', { playFails: true, latencyMs: 100 });
    await press(7);
    await pass(100);
    expect(store.getSnapshot().toast?.message).toBe('BeatBaton did not answer');
    await pass(100); // the fresh answer: still The Current
    expect(light()).not.toHaveAttribute('data-tune');
    expect(heard()).toBe('On air: The Current');
    expect(key(4)).toHaveAttribute('data-playing', 'true');
    expect(key(7)).toHaveAttribute('data-tuning', 'false');
    expect(dial()).toBeNull();
    expect(strip()).toHaveAttribute('data-state', 'playing');
  });

  it('does not wait for ever when no fresh answer comes', async () => {
    const { server } = deck('house', { playFails: true });
    server.fetch = () => Promise.reject(new TypeError('offline'));
    await press(7);
    // the look for what is on fails too, so only the clock can end it
    await pass(SETTLE_MS - 10);
    expect(light()).toHaveAttribute('data-tune', 'tuning');
    await pass(10);
    expect(light()).not.toHaveAttribute('data-tune');
    expect(dial()).toBeNull();
  });
});

describe('tuning: this phone', () => {
  it('opens the stream, then locks when it plays', async () => {
    const { audio } = deck('phone');
    audio.play = () => new Promise<void>(() => {}); // still loading
    await press(7);
    expect(dial()).toHaveTextContent('Tuning this phone to');
    expect(dial()).toHaveTextContent('Opening the stream ...');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
    expect(key(7)).toHaveAttribute('data-tune', 'tuning');
    await pass(TUNE_MIN_MS);
    act(() => audio.emit('playing'));
    expect(light()).toHaveAttribute('data-tune', 'locking');
    expect(heard()).toBe('On air: WYEP 91.3');
    await pass(LOCK_MS);
    expect(dial()).toBeNull();
  });

  it('a second press mid-motion starts again towards the new station', async () => {
    const { audio } = deck('phone');
    audio.play = () => new Promise<void>(() => {});
    await press(7);
    const first = light().querySelector('.light-sign');
    await pass(500);
    await press(1);
    expect(heard()).toBe(`Tuning in: ${key(1).getAttribute('aria-label')?.split(',')[0]}`);
    expect(key(1)).toHaveAttribute('data-tune', 'tuning');
    expect(key(7)).not.toHaveAttribute('data-tune');
    // from where the needle was heading, and the sign warms from cold again
    expect(run()).toHaveAttribute(
      'data-from',
      String(pipAt(6, document.querySelectorAll('.stkey').length)),
    );
    expect(run()).toHaveAttribute('data-to', '0');
    expect(light().querySelector('.light-sign')).not.toBe(first);
    // the shortest counts from the second press
    act(() => audio.emit('playing'));
    await pass(TUNE_MIN_MS - 1);
    expect(light()).toHaveAttribute('data-tune', 'tuning');
    await pass(1);
    expect(light()).toHaveAttribute('data-tune', 'locking');
  });

  it('a stream that will not start ends at once', async () => {
    const { audio } = deck('phone');
    audio.play = () => new Promise<void>(() => {});
    await press(7);
    act(() => audio.emit('error'));
    expect(light()).not.toHaveAttribute('data-tune');
    expect(dial()).toBeNull();
    expect(key(7)).toHaveAttribute('data-playing', 'false');
  });

  it('does not tune in again when the station that is on only buffers', async () => {
    const { audio } = deck('phone');
    act(() => audio.emit('waiting'));
    expect(light()).not.toHaveAttribute('data-tune');
    expect(dial()).toBeNull();
  });
});

describe('tuning: reduced motion', () => {
  it('keeps the words and nothing that sweeps or shivers', async () => {
    stubMedia({ '(prefers-reduced-motion: reduce)': true });
    deck();
    await press(7);
    expect(dial()).toHaveAttribute('data-still', 'true');
    expect(dial()).toHaveTextContent('Tuning the house to');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
    expect(light()).toHaveAttribute('data-still', 'true');
    expect(key(7)).not.toHaveAttribute('data-tune');
    expect(strip()).not.toHaveAttribute('data-tune');
    await pass(SWITCH_MS);
    expect(dial()).toHaveAttribute('data-phase', 'locking');
    expect(dial()?.querySelector('.tune-wash')).toBeNull();
    await pass(LOCK_MS);
    expect(dial()).toBeNull();
  });
});

describe('tuning: the words and the dial', () => {
  it('adds no status role and no em dash, and the dial is not read aloud', async () => {
    deck();
    await press(7);
    expect(screen.queryByRole('status')).toBeNull();
    expect(dial()).toHaveAttribute('aria-hidden', 'true');
    expect(document.body.textContent).not.toContain('\u2014');
  });

  it('spreads the pips from end to end, and never swings off the dial', () => {
    expect(pipAt(0, 13)).toBe(0);
    expect(pipAt(12, 13)).toBe(100);
    expect(pipAt(0, 1)).toBe(50);
    expect(overshoot(0, 50)).toBe(10);
    expect(overshoot(100, 50)).toBe(-10);
    expect(overshoot(0, 100)).toBe(2);
    expect(overshoot(100, 0)).toBe(-2);
  });
});
