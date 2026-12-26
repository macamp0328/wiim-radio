import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePresence } from './motion';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('keeps what has gone for as long as it takes to leave, and no longer', () => {
  const { result, rerender } = renderHook(({ now }) => usePresence(now, 150), {
    initialProps: { now: null as string | null },
  });
  expect(result.current).toEqual({ shown: null, leaving: false });
  rerender({ now: 'a' });
  expect(result.current).toEqual({ shown: 'a', leaving: false });
  rerender({ now: null });
  expect(result.current).toEqual({ shown: 'a', leaving: true });
  act(() => void vi.advanceTimersByTime(150));
  expect(result.current).toEqual({ shown: null, leaving: false });
});

it('is simply there again when it comes back on its way out', () => {
  const { result, rerender } = renderHook(({ now }) => usePresence(now, 150), {
    initialProps: { now: 'a' as string | null },
  });
  rerender({ now: null });
  act(() => void vi.advanceTimersByTime(100));
  rerender({ now: 'b' });
  act(() => void vi.advanceTimersByTime(500));
  expect(result.current).toEqual({ shown: 'b', leaving: false });
});
