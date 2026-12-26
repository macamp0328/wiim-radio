import { afterEach, describe, expect, it, vi } from 'vitest';
import { Actor, arc, give } from './actor';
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
      lies: () => ({ x1: 10, x2: 90, y: 50 }),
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

describe('a jump', () => {
  it('is one curve, with the same pull on the way up and down', () => {
    const path = arc({ x: 0, y: 100 }, { x: 140, y: 160 }, 40);
    expect(path[0]).toEqual({ x: 0, y: 100 });
    expect(path.at(-1)).toEqual({ x: 140, y: 160 });
    expect(Math.min(...path.map((p) => p.y))).toBeGreaterThanOrEqual(40);
    expect(Math.min(...path.map((p) => p.y))).toBeLessThan(42);
    // Each step falls short of the one before by the same: that is what a throw looks like.
    const steps = path.slice(1).map((p, i) => p.y - (path[i]?.y ?? 0));
    const pull = steps.slice(1).map((s, i) => s - (steps[i] ?? 0));
    for (const one of pull) expect(Math.abs(one - (pull[0] ?? 0))).toBeLessThan(0.5);
  });

  it('straight up and down, or level, is not a number gone wrong', () => {
    for (const p of [
      ...arc({ x: 5, y: 50 }, { x: 5, y: 50 }, 50),
      ...arc({ x: 0, y: 50 }, { x: 9, y: 80 }, 50),
    ])
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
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
