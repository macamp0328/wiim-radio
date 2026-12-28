import { afterEach, describe, expect, it, vi } from 'vitest';
import { choose } from './cast';
import type { Platform, World } from './world';

afterEach(() => vi.restoreAllMocks());

const ledge = (id: string, kind: Platform['kind'], wide = 90): Platform => {
  const at = () => ({ x1: 0, x2: wide, y: 100 });
  return { id, kind, look: at, lies: at, seat: at };
};
const world = (platforms: Platform[], playing: string | null = null): World => ({
  platforms: () => platforms,
  host: () => document.body,
  live: () => true,
  playing: () => playing,
  still: false,
});

/** Every act that turns up as the dice go round. */
const acts = (of: World, asked: string | null = null) => {
  const seen = new Set<string>();
  for (let r = 0; r < 1; r += 0.01) {
    vi.spyOn(Math, 'random').mockReturnValue(r);
    const visit = choose(of, asked);
    if (visit) seen.add(`${visit.act} ${visit.plat.id}`);
  }
  return seen;
};

describe('who comes', () => {
  const [key, on, strip] = [ledge('k1', 'key'), ledge('k2', 'key'), ledge('strip', 'strip', 340)];

  it('dances only on what plays, and asks only about what it is told', () => {
    const seen = acts(world([key, on, strip], 'k2'), 'k1');
    expect(seen).toContain('dance k2');
    expect(seen).not.toContain('dance k1');
    expect(seen).toContain('ask k1');
    expect(seen).toContain('sit strip');
    expect(seen).toContain('peek strip');
    expect(seen).toContain('cartwheel strip');
    expect([...acts(world([key, strip]))].some((s) => /ask|dance/.test(s))).toBe(false);
  });

  it('does without what has no place, and stays away when nothing has', () => {
    expect([...acts(world([key]))].map((s) => s.split(' ')[0]).sort()).toEqual([
      'peek',
      'sit',
      'stroll',
    ]);
    expect(choose(world([]), null)).toBeNull();
  });

  it('sends the one with headphones for a walk to say hello', () => {
    expect(choose(world([key, on, strip], 'k2'), 'k1', true)).toMatchObject({
      act: 'stroll',
      phones: true,
    });
  });
});
