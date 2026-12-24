import { describe, expect, it } from 'vitest';
import { countSides, type Marker } from './counts';

const room = { left: 0, top: 0, right: 300, bottom: 300 };
const at = (id: string, x: number, y: number, more: Partial<Marker> = {}): Marker => ({
  id,
  x,
  y,
  half: 14,
  hat: false,
  count: null,
  ...more,
});

describe('the side a listener number hangs on', () => {
  it('is the right one where nothing is in the way', () => {
    expect(countSides([at('a', 100, 100, { count: 3 })], room).get('a')).toBe('right');
  });

  it('is the left one at the right edge', () => {
    expect(countSides([at('a', 285, 100, { count: 128 })], room).get('a')).toBe('left');
  });

  it("keeps off a neighbour's hat below", () => {
    const neighbour = at('b', 118, 144, { hat: true });
    expect(countSides([at('a', 100, 100, { count: 3 }), neighbour], room).get('a')).toBe('left');
  });

  it('gives nothing to a station with no number', () => {
    expect(countSides([at('a', 100, 100)], room).size).toBe(0);
  });
});
