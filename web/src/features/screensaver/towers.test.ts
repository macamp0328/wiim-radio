import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import type { Home } from '../map/atlas';
import { airOf } from './air';
import { faceOn, layTowers, type Standing, tangles } from './towers';

const stations = sampleSet('house').now.stations;
const LINEUP: Standing[] = stations.flatMap((s) => {
  if (!s.look) return [];
  const { kind, shares, pin } = airOf(s.name);
  return [{ id: s.name, lat: s.look.lat as number, lon: s.look.lon as number, kind, shares, pin }];
});
const HOMES: [string, Home][] = [
  ['nowhere known', null],
  ['New York', { lat: 40.7, lon: -74 }],
  ['Chicago', { lat: 41.9, lon: -87.6 }],
  ['Seattle', { lat: 47.6, lon: -122.3 }],
  ['Europe', { lat: 50.1, lon: 8.7 }],
  ['Hawaii', { lat: 21, lon: -157 }],
];

describe('the towers (#434)', () => {
  it.each(HOMES)('do not tangle, with the listener in %s', (_, home) => {
    // Phones, a wide window and a TV.
    for (const wide of [288, 328, 360, 400, 600, 1000]) {
      const laid = layTowers(LINEUP, home, wide);
      expect(tangles(laid, wide), `${wide} px`).toEqual({
        crossed: 0,
        touching: 0,
        hidden: 0,
        you: 0,
      });
    }
  });

  it('stand up, and are not too tall', () => {
    for (const wide of [328, 400, 1000]) {
      const { masts, height } = layTowers(LINEUP, null, wide);
      for (const { foot, top, pin } of masts) {
        expect(top.y).toBeGreaterThan(0);
        expect(top.y).toBeLessThan(height);
        if (pin) continue;
        expect((foot.y - top.y) / faceOn(wide)).toBeLessThan(4.2);
        expect(Math.abs(top.x - foot.x)).toBeLessThan((foot.y - top.y) * 0.6);
      }
    }
  });

  it('puts the pins of the East out at sea, and only a few', () => {
    const { masts } = layTowers(LINEUP, null, 360);
    const pins = masts.filter((m) => m.pin);
    expect(pins).toHaveLength(3);
    for (const { foot, top } of pins) expect(top.x).toBeGreaterThan(foot.x);
  });

  it('has WXYC and WUNC on one mast, as they are', () => {
    const { masts } = layTowers(LINEUP, null, 360);
    const shared = masts.filter((m) => m.faces.length > 1);
    expect(shared).toHaveLength(1);
    expect(shared[0]?.faces.map((f) => f.id.split(' ')[0]).sort()).toEqual(['WUNC', 'WXYC']);
  });

  it('is the same picture whatever order the stations come in', () => {
    const one = layTowers(LINEUP, null, 360);
    expect(layTowers([...LINEUP].reverse(), null, 360).masts).toEqual(one.masts);
  });
});

describe('what a station broadcasts from', () => {
  it('is looked up for the whole lineup', () => {
    for (const s of stations) expect(airOf(s.name).km, s.name).toBeGreaterThan(0);
  });

  it('claims no reach for a station nobody has looked up', () => {
    expect(airOf('WXXX 99.9')).toEqual({ kind: 'lattice' });
  });
});
