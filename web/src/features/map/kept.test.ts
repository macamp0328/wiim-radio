import { expect, it, vi } from 'vitest';
import { kept } from './kept';

it('makes each thing once, and forgets the oldest', () => {
  const make = vi.fn((n: number) => ({ n }));
  const get = kept<{ n: number }>(2);
  const one = get('1', () => make(1));
  expect(get('1', () => make(1))).toBe(one);
  get('2', () => make(2));
  get('3', () => make(3));
  expect(make).toHaveBeenCalledTimes(3);
  get('1', () => make(1));
  expect(make).toHaveBeenCalledTimes(4);
});
