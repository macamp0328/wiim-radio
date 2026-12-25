import { describe, expect, it } from 'vitest';
import { wideFor } from './measure';

describe('the width a drawing is laid out for', () => {
  it("is a phone's before anything is measured", () => {
    expect(wideFor(0)).toBe(344);
    expect(wideFor(344)).toBe(344);
  });

  it('counts a drawing as a little narrower, never as wider, than it is', () => {
    for (let width = 200; width <= 1400; width++) {
      expect(wideFor(width)).toBeLessThanOrEqual(width + 0.5);
      expect(wideFor(width)).toBeGreaterThan(width - 8);
    }
  });

  it('holds still for a pixel or two', () => {
    expect(wideFor(313)).toBe(wideFor(312));
    expect(wideFor(311.6)).toBe(wideFor(312));
  });
});
