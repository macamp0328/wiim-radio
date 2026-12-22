import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import { stubMedia } from '../../theme/testMedia';
import Light from './index';
import { KNOCK_LOUDNESS, moves, planKnock } from './knock';

/** Numbers in turn, over and over, in place of chance. */
const dice =
  (...values: number[]) =>
  () => {
    const value = values.shift() as number;
    values.push(value);
    return value;
  };

/** What the knocks of one test asked Web Audio for. */
const audio = { started: [] as number[], stopped: [] as number[], loud: [] as number[] };

const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});
const node = () => ({
  connect: (to: unknown) => to,
  disconnect: vi.fn(),
  start: (at: number) => audio.started.push(at),
  stop: (at: number) => audio.stopped.push(at),
  gain: param(),
  frequency: param(),
  Q: param(),
  type: '',
  buffer: null,
});

/** Enough of Web Audio. One class for the whole file, as a browser has: the page keeps a context. */
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  resume = () => Promise.resolve();
  suspend = () => Promise.resolve();
  createGain() {
    const gain = node();
    const at = audio.loud.push(0) - 1;
    Object.defineProperty(gain.gain, 'value', { set: (v: number) => (audio.loud[at] = v) });
    return gain;
  }
  createOscillator = node;
  createBiquadFilter = node;
  createBufferSource = node;
  createBuffer = (_: number, length: number) => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  };
}

function fakeAudio() {
  for (const list of Object.values(audio)) list.length = 0;
  vi.stubGlobal('AudioContext', FakeContext);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const sign = () => document.querySelector('.light') as HTMLElement;

/** The sign on a sample house, with the pretend speaker to listen to and `animate` watched. */
function onDeck(still = false, onSaver?: () => void) {
  stubMedia(still ? { '(prefers-reduced-motion: reduce)': true } : {});
  // jsdom has no Element.animate: give it one, to see whether the sign asks to move.
  const animate = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
  const s = createSampleStore({ set: 'phone' });
  const light = <Light />;
  render(
    <OnAirProvider store={s.store}>
      {onSaver ? (
        // biome-ignore lint/a11y: a stand-in for the screensaver, which leaves on a click
        <div className="saver" data-covering="true" onClick={onSaver}>
          {light}
        </div>
      ) : (
        light
      )}
    </OnAirProvider>,
  );
  return { s, animate };
}

describe('what a tap sounds like', () => {
  it('is static or a mic check, different each time, and always under a second', () => {
    const kinds = new Set<string>();
    const lengths = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const plan = planKnock();
      kinds.add(plan.kind);
      lengths.add(plan.length);
      expect(plan.length).toBeLessThan(1);
      expect(plan.hits.length).toBeGreaterThanOrEqual(2);
      expect(Math.max(...plan.hits)).toBeLessThan(plan.length);
    }
    expect([...kinds].sort()).toEqual(['mic', 'static']);
    expect(lengths.size).toBeGreaterThan(20);
  });

  it('moves the sign on the same beat, in order', () => {
    for (const random of [dice(0, 0), dice(0, 1), dice(0.9, 0), dice(0.9, 0.99)]) {
      const plan = planKnock(random);
      const { box, ink, ms } = moves(plan);
      for (const frames of [box, ink]) {
        const at = frames.map((f) => f.offset as number);
        expect(at).toEqual([...at].sort((a, b) => a - b));
        expect(at[0]).toBe(0);
        expect(at.at(-1)).toBe(1);
      }
      expect(box).toHaveLength(plan.hits.length * 2 + 2);
      expect(ms).toBeLessThan(1000);
    }
  });
});

describe('a tap on the sign', () => {
  it('makes a quiet sound and moves, and touches nothing else', () => {
    fakeAudio();
    const { s, animate } = onDeck();
    const before = sign().textContent;
    const calls = s.server.calls.length;
    const played = [...s.audio.log];

    fireEvent.click(sign());

    expect(audio.started.length).toBeGreaterThan(0);
    expect(audio.loud[0]).toBe(KNOCK_LOUDNESS);
    expect(KNOCK_LOUDNESS).toBeLessThanOrEqual(0.2);
    // it ends by itself, inside a second
    expect(Math.max(...audio.stopped)).toBeLessThan(1);
    expect(animate).toHaveBeenCalledTimes(2);
    // what is playing is not touched, and a screen reader hears nothing new
    expect(s.server.calls).toHaveLength(calls);
    expect(s.audio.log).toEqual(played);
    expect(sign().textContent).toBe(before);
    expect(sign()).not.toHaveAttribute('tabindex');
    expect(sign()).not.toHaveAttribute('role');
  });

  it('under reduced motion sounds, and holds still', () => {
    fakeAudio();
    const { animate } = onDeck(true);
    fireEvent.click(sign());
    expect(audio.started.length).toBeGreaterThan(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it('on the screensaver only lets the tap through, to go back', () => {
    fakeAudio();
    const reached = vi.fn();
    const { animate } = onDeck(false, reached);
    fireEvent.click(sign());
    expect(reached).toHaveBeenCalled();
    expect(audio.started).toHaveLength(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it('with no Web Audio still moves', () => {
    vi.stubGlobal('AudioContext', undefined);
    const { animate } = onDeck();
    fireEvent.click(sign());
    expect(animate).toHaveBeenCalledTimes(2);
  });
});
