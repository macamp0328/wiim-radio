import { afterEach, describe, expect, it, vi } from 'vitest';
import { Actor, arc, give, shadows } from './actor';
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
      kind: 'key' as const,
      look: () => ({ x1: 10, x2: 90, y: 50 }),
      lies: () => ({ x1: 10, x2: 90, y: 50 }),
      seat: () => null,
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

  it('walks on at the height of its ledge when that goes down', () => {
    const layer = document.body.appendChild(document.createElement('div'));
    let y = 50;
    const lies = () => ({ x1: 10, x2: 90, y });
    const world: World = {
      platforms: () => [],
      host: () => layer,
      live: () => true,
      playing: () => null,
      still: false,
    };
    const one = new Actor(
      world,
      { id: 'a', kind: 'key', look: lies, lies, seat: () => null },
      { size: 1, at: 0 },
    );
    void one.walk(1);
    y = 62;
    one.keepOn();
    expect(one.el.style.top).toBe('12px');
    one.settle();
    expect(one.el.style.top).toBe('');
    expect(one.el.style.transform).toContain('62px');
    one.remove();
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

describe('the shadow of a jump', () => {
  it('stays on the ledges, small and faint while it is high, and is nowhere between them', () => {
    const [from, to] = [
      { x1: 0, x2: 40, y: 100 },
      { x1: 100, x2: 140, y: 100 },
    ];
    const path = arc({ x: 20, y: 100 }, { x: 120, y: 100 }, 60);
    const under = shadows(path, from, to);
    path.forEach((p, i) => {
      const { transform, opacity } = under[i] as { transform: string; opacity: number };
      const over = (p.x >= -8 && p.x <= 48) || (p.x >= 92 && p.x <= 148);
      if (!over) {
        expect(opacity).toBe(0);
        return;
      }
      // As far down from the creature as the creature is up.
      expect(Number(/translateY\((.+?)px/.exec(transform)?.[1])).toBeCloseTo(100 - p.y);
      expect(opacity).toBeCloseTo(1 - (100 - p.y) / 60);
    });
    expect(under[0]?.opacity).toBe(1);
    expect(under.at(-1)?.opacity).toBe(1);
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
