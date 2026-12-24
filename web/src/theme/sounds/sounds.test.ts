import { afterEach, describe, expect, it, vi } from 'vitest';
import { CEILING, LOUDNESS, levelling, pick } from './bank';
import { forgetSounds, loadSounds, playSound, SOUNDS_KEY, setSounds, soundsOn } from './index';

const RATE = 1000;
const signal = (...parts: [number, number][]) =>
  Float32Array.from(
    parts.flatMap(([seconds, level]) =>
      Array.from({ length: seconds * RATE }, (_, i) => (i % 2 ? level : -level)),
    ),
  );

/** Every take that was started, by the order in which it was unpacked. */
const started: number[] = [];

const node = () => ({
  connect: (to: unknown) => to,
  disconnect: () => {},
  gain: { value: 0 },
});

class FakeContext {
  destination = {};
  resume = () => Promise.resolve();
  suspend = () => Promise.resolve();
  createGain = node;
  createBufferSource() {
    const source = {
      ...node(),
      buffer: null as { id: number } | null,
      start: () => void started.push(source.buffer?.id ?? 0),
    };
    return source;
  }
}

let unpacked = 0;
class FakeOffline {
  decodeAudioData() {
    const samples = signal([0.1, 0.5]);
    return Promise.resolve({
      id: ++unpacked,
      sampleRate: RATE,
      getChannelData: () => samples,
    });
  }
}

const browser = () => {
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('OfflineAudioContext', FakeOffline);
};

afterEach(() => {
  forgetSounds();
  started.length = 0;
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('which take, and how loud', () => {
  it('never plays the same take twice running, and reaches every take', () => {
    let last = -1;
    const heard = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const next = pick(4, last);
      expect(next).not.toBe(last);
      heard.add(next);
      last = next;
    }
    expect([...heard].sort()).toEqual([0, 1, 2, 3]);
    expect(pick(1, 0)).toBe(0);
  });

  it('brings a quiet take and a loud one to the same loudness, under the ceiling', () => {
    expect(0.02 * levelling(signal([0.1, 0.02]), RATE)).toBeCloseTo(LOUDNESS, 3);
    expect(0.5 * levelling(signal([0.1, 0.5]), RATE)).toBeCloseTo(LOUDNESS, 3);
    expect(0.5 * levelling(signal([0.001, 0.5], [0.2, 0]), RATE)).toBeLessThanOrEqual(CEILING);
    expect(levelling(signal([0.1, 0]), RATE)).toBe(1);
  });
});

describe('the player', () => {
  it('plays a take with the press once loaded, a different one each time', async () => {
    browser();
    await loadSounds();
    for (let i = 0; i < 12; i++) playSound('stop');
    expect(started).toHaveLength(12);
    expect(started.every((id, i) => id !== started[i - 1])).toBe(true);
    expect(new Set(started).size).toBeGreaterThan(1);
  });

  it('is silent, not late, for a press before the takes are in', async () => {
    browser();
    playSound('key');
    await loadSounds();
    expect(started).toHaveLength(0);
  });

  it('off says nothing, and the device remembers', async () => {
    browser();
    await loadSounds();
    setSounds(false);
    playSound('key');
    expect(started).toHaveLength(0);
    expect(localStorage.getItem(SOUNDS_KEY)).toBe('off');
    forgetSounds();
    expect(soundsOn()).toBe(false);
  });

  it('does no harm where there is no Web Audio, or a take will not load', async () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('OfflineAudioContext', undefined);
    await expect(loadSounds()).resolves.toBeUndefined();
    expect(() => playSound('stop')).not.toThrow();
    expect(playSound('air')).toEqual([0, 0.19]);
  });
});
