import { afterEach, describe, expect, it, vi } from 'vitest';
import { Actor } from './actor';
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
