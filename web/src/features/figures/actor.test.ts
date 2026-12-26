import { afterEach, describe, expect, it, vi } from 'vitest';
import { Actor, give } from './actor';
import type { World } from './world';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('a creature in the middle of a move', () => {
  it('is left where the move has it until the move settles, or is halted', async () => {
    vi.useFakeTimers();
    const layer = document.body.appendChild(document.createElement('div'));
    const world: World = {
      platforms: () => [],
      host: () => layer,
      live: () => true,
      playing: () => null,
      still: false,
    };
    const ledge = {
      id: 'a',
      depth: 'front' as const,
      kind: 'key' as const,
      look: () => ({ x1: 10, x2: 90, y: 50 }),
    };
    const one = new Actor(world, ledge, { size: 1, at: 0 });
    const home = one.el.style.transform;
    void one.glide({ x: 5, y: 5 }, 100);
    await vi.advanceTimersByTimeAsync(200);
    // Hanging, or peeking over: the move is not done with yet.
    expect(one.moving).toBe(true);
    expect(one.el.style.transform).not.toBe(home);
    one.settle();
    expect(one.moving).toBe(false);
    expect(one.el.style.transform).toBe(home);
    void one.glide({ x: 5, y: 5 }, 100);
    one.halt();
    expect(one.moving).toBe(false);
  });
});

describe('a key that gives under a landing', () => {
  const key = (latched?: string) => {
    const el = document.body.appendChild(document.createElement('button'));
    if (latched) el.dataset.latched = latched;
    return el;
  };

  it('goes down a little, and comes up by itself', () => {
    vi.useFakeTimers();
    const el = key('false');
    give(el);
    expect(el.dataset.pressed).toBe('true');
    expect(el.style.getPropertyValue('--press-y')).toBe('3px');
    vi.runAllTimers();
    expect(el.dataset.pressed).toBeUndefined();
    expect(el.getAttribute('style')).toBeFalsy();
  });

  it('never comes up for it when it is down already, as the playing one is', () => {
    vi.useFakeTimers();
    const el = key('true');
    give(el);
    give(el); // two at once
    // Pressed would put it at 3 px, over what it is latched at. By its own depth: Save is shallower.
    expect(el.dataset.pressed).toBeUndefined();
    expect(el.style.getPropertyValue('--latch-y')).toBe('calc(var(--d) - 2px)');
    vi.runAllTimers();
    expect(el.getAttribute('style')).toBeFalsy();
  });
});
