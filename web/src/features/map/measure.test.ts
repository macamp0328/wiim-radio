import { describe, expect, it } from 'vitest';
import { unitFor } from './measure';

describe('map units in a pixel', () => {
  it('is 1 at the drawn width, and before anything is measured', () => {
    expect(unitFor(344)).toBe(1);
    expect(unitFor(0)).toBe(1);
  });

  it('counts a small drawing as a little smaller, never as bigger, than it is', () => {
    for (let width = 200; width <= 520; width++) {
      expect(unitFor(width)).toBeGreaterThanOrEqual(344 / (width + 0.5));
      expect(unitFor(width)).toBeLessThan(344 / (width - 8));
    }
  });

  it('holds still for a pixel or two', () => {
    expect(unitFor(313)).toBe(unitFor(312));
    expect(unitFor(311.6)).toBe(unitFor(312));
  });
});
