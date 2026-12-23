import { describe, expect, it } from 'vitest';
import { brushes, hold, type Pluck, SLIP, settled, stringPath } from './strings';

// A string straight down from (100, 0) to (100, 100).
const a = { x: 100, y: 0 };
const b = { x: 100, y: 100 };
const loose = (): Pluck => ({ held: null, amp: 0, since: 0, at: 0.5 });

describe('a string', () => {
  it('is straight at rest', () => {
    expect(stringPath(a, b)).toBe('M100 0L100 100');
  });

  it('feels a finger that crosses it, and not one that passes beside or beyond it', () => {
    expect(brushes({ x: 90, y: 50 }, { x: 110, y: 50 }, a, b)).toBe(true);
    expect(brushes({ x: 90, y: 50 }, { x: 98, y: 50 }, a, b)).toBe(false);
    expect(brushes({ x: 90, y: 120 }, { x: 110, y: 120 }, a, b)).toBe(false);
  });

  it('bends to the finger, and slips off it when pulled too far', () => {
    const pluck = loose();
    hold(pluck, { x: 108, y: 50 }, a, b, 1);
    expect(stringPath(a, b, 1, pluck)).toBe('M100 0L108 50L100 100');
    hold(pluck, { x: 100 + SLIP + 5, y: 50 }, a, b, 2);
    expect(pluck.held).toBeNull();
    // loose, it bows out to the side it was pulled, then settles straight
    expect(stringPath(a, b, 2, pluck)).toMatch(/^M100 0Q12\d(\.\d)? 50 100 100$/);
    expect(settled(pluck, 2.1)).toBe(false);
    expect(settled(pluck, 6)).toBe(true);
    expect(stringPath(a, b, 6, pluck)).toBe('M100 0L100 100');
  });

  it('never quite rests on the station on air', () => {
    expect(stringPath(a, b, 0.1, null, true)).not.toBe(stringPath(a, b));
  });
});
