import { expect, it } from 'vitest';
import { movedOn } from './useKeepPlace';

it('puts the crawl where the words are where they were, always once round', () => {
  expect(movedOn(0.5, 0, 1000)).toBe(0.5);
  // The words now lie 100 px too far to the right: a tenth further on.
  expect(movedOn(0.5, -100, 1000)).toBeCloseTo(0.6);
  expect(movedOn(0.05, 100, 1000)).toBeCloseTo(0.95); // over the seam, where the list is again
  expect(movedOn(0.95, -100, 1000)).toBeCloseTo(0.05);
});
