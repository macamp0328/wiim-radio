import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STILL_MS, useLayoutWidth, wideFor } from './measure';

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

describe('the width, while the box keeps changing (#472)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  /** The hook, with every width it was asked to lay out for. */
  function laidOut(first: number | null) {
    const laid: number[] = [];
    const hook = renderHook(
      (width: number | null) => {
        const wide = useLayoutWidth(width);
        if (laid.at(-1) !== wide) laid.push(wide);
        return wide;
      },
      { initialProps: first },
    );
    return { laid, hook };
  }

  it('takes the first width at once', () => {
    const { hook, laid } = laidOut(null);
    hook.rerender(880);
    expect(hook.result.current).toBe(880);
    expect(laid).toEqual([344, 880]);
  });

  it('takes a single change at once, as when a phone is turned', async () => {
    const { hook } = laidOut(400);
    await wait(5000);
    hook.rerender(896);
    expect(hook.result.current).toBe(896);
    await wait(5000);
    hook.rerender(400);
    expect(hook.result.current).toBe(400);
  });

  it('lays a dragged window out as it starts, and again once it is still', async () => {
    const { hook, laid } = laidOut(880);
    await wait(5000);
    for (let width = 864; width >= 496; width -= 16) {
      hook.rerender(width);
      await wait(16);
    }
    // The first step, and then nothing while the width keeps moving.
    expect(hook.result.current).toBe(864);
    await wait(STILL_MS - 20);
    expect(hook.result.current).toBe(864);
    await wait(40);
    expect(hook.result.current).toBe(496);
    expect(laid).toEqual([880, 864, 496]);
  });

  it('lays out nothing more when the drag ends where it was laid out last', async () => {
    const { hook, laid } = laidOut(880);
    await wait(5000);
    for (const width of [864, 800, 720, 800, 864]) {
      hook.rerender(width);
      await wait(16);
    }
    await wait(STILL_MS);
    expect(laid).toEqual([880, 864]);
  });
});
