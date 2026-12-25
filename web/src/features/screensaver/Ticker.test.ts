import { describe, expect, it } from 'vitest';
import { evenPace } from './Ticker';

describe("the crawl's pace on a TV", () => {
  it.each([0.75, 1, 1.25, 1.333, 1.5, 2, 3])(
    'is whole pixels at every frame: ratio %s',
    (ratio) => {
      const step = (evenPace(ratio) * ratio) / 60;
      expect(step).toBeCloseTo(Math.round(step), 9);
      expect(Math.round(step)).toBeGreaterThan(0);
      expect(evenPace(ratio)).toBeGreaterThanOrEqual(60);
      expect(evenPace(ratio)).toBeLessThanOrEqual(96);
    },
  );
});
