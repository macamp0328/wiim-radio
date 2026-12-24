import { describe, expect, it } from 'vitest';
import { CEILING, cuts, LOUDNESS, levelling, pick } from './bank';
import { SOUNDS } from './list';
import { seeded } from './synth';

const RATE = 1000;
const signal = (...parts: [number, number][]) =>
  Float32Array.from(
    parts.flatMap(([seconds, level]) =>
      Array.from({ length: seconds * RATE }, (_, i) => (i % 2 ? level : -level)),
    ),
  );

describe('the sound bank', () => {
  it('never plays the same take twice running, and reaches every take', () => {
    const random = seeded(7);
    let last = -1;
    const heard = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const next = pick(5, last, random);
      expect(next).not.toBe(last);
      heard.add(next);
      last = next;
    }
    expect([...heard].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(pick(1, 0, random)).toBe(0);
  });

  it('brings a quiet take and a loud one to the same loudness', () => {
    const quiet = levelling(signal([0.1, 0.02]), RATE);
    const loud = levelling(signal([0.1, 0.5]), RATE);
    expect(0.02 * quiet).toBeCloseTo(LOUDNESS, 3);
    expect(0.5 * loud).toBeCloseTo(LOUDNESS, 3);
  });

  it('never lifts a sharp click past the ceiling', () => {
    const click = signal([0.001, 0.5], [0.2, 0]);
    expect(0.5 * levelling(click, RATE)).toBeLessThanOrEqual(CEILING);
    expect(levelling(signal([0.1, 0]), RATE)).toBe(1);
  });

  it('cuts a longer recording at its sounds, loudest first kept, in their own order', () => {
    const data = signal([0.3, 0], [0.05, 0.4], [0.4, 0], [0.05, 0.1], [0.4, 0], [0.05, 0.8]);
    expect(cuts(data, RATE).map(([from]) => from)).toEqual([300, 750, 1200]);
    expect(cuts(data, RATE, 2).map(([from]) => from)).toEqual([300, 1200]);
    expect(cuts(signal([0.5, 0]), RATE)).toEqual([]);
  });

  it('names every candidate once, and credits every recording', () => {
    const all = SOUNDS.flatMap((s) => s.candidates);
    expect(new Set(all.map((c) => c.name)).size).toBe(all.length);
    for (const c of all) {
      expect(Boolean(c.takes) !== Boolean(c.recipe), c.name).toBe(true);
      if (c.takes) expect(c.credit?.page, c.name).toMatch(/^https:/);
    }
  });
});
