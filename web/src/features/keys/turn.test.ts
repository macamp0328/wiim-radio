import { describe, expect, it } from 'vitest';
import { aim, glide, stationsPassing } from './turn';

const PLACES = Array.from({ length: 17 }, (_, i) => i * 230);

describe('where a flick sends the dial', () => {
  it('goes further the harder it is, and stops at the ends', () => {
    expect([0.05, 0.4, 1.4, 3, 6].map((speed) => aim(PLACES, 0, speed))).toEqual([0, 1, 2, 4, 8]);
    expect(aim(PLACES, 3600, 6)).toBe(16);
    expect(aim(PLACES, 300, -6)).toBe(0);
  });

  it('never falls back, however light', () => {
    expect(aim(PLACES, 240, 0.25)).toBe(2);
    expect(aim(PLACES, 450, -0.25)).toBe(1);
  });
});

describe('how it comes to rest', () => {
  it('leaves at the speed of the finger, only slows down, and ends on the station', () => {
    const turn = glide(0, 460, 1.4);
    const steps = Array.from({ length: 20 }, (_, i) => turn.at((turn.length * i) / 19));
    const gone = steps.slice(1).map((at, i) => at - (steps[i] ?? 0));
    expect(gone.every((far, i) => i === 0 || far < (gone[i - 1] ?? 0))).toBe(true);
    expect(turn.at(10) / 10).toBeGreaterThan(1.2);
    expect(turn.at(10) / 10).toBeLessThan(2.2);
    expect(turn.at(turn.length)).toBe(460);
  });

  it('is never slow: a second or so for the longest', () => {
    for (const [far, speed] of [
      [1, 0],
      [115, 0],
      [230, 0.25],
      [3680, 8],
    ] as const) {
      expect(glide(0, far, speed).length).toBeLessThanOrEqual(1100);
    }
  });
});

describe('the click', () => {
  it('comes as a station reaches the needle, not halfway there, and once', () => {
    const passing = stationsPassing(PLACES, 0);
    expect([60, 130, 200, 225, 230, 236].map(passing)).toEqual([-1, -1, -1, 1, -1, -1]);
    expect(passing(100)).toBe(-1); // back a little, and to it again
    expect(passing(230)).toBe(-1);
  });

  it('is one for the nearest when several go by between two pictures', () => {
    const passing = stationsPassing(PLACES, 0);
    expect(passing(720)).toBe(3);
  });
});
