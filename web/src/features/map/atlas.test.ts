import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { type Home, hides, keyRoom, layAtlas, naturalHeight, type Site } from './atlas';

const SITES: Site[] = sampleSet('padded').now.stations.flatMap((s) =>
  s.look ? [{ id: String(s.slot), lat: s.look.lat as number, lon: s.look.lon as number }] : [],
);
const HOMES: [string, Home][] = [
  ['nowhere known', null],
  ['New York', { lat: 40.7, lon: -74 }],
  ['Chicago', { lat: 41.9, lon: -87.6 }],
  ['Los Angeles', { lat: 34, lon: -118.2 }],
  ['Austin', { lat: 30.3, lon: -97.7 }],
  ['Europe', { lat: 50.1, lon: 8.7 }],
  ['Hawaii', { lat: 21, lon: -157 }],
];

describe('the atlas pins (#434)', () => {
  it.each(HOMES)('nothing lies on anything, with the listener in %s', (_, home) => {
    // Screens 320, 360, 390 and 427 wide, and a wide window's column.
    for (const wide of [264, 304, 328, 368, 520]) {
      const { pins, clashes } = layAtlas(SITES, home, wide);
      expect(clashes, `${wide} px`).toBe(0);
      expect(pins.size).toBe(18);
      const all = [...pins.values()];
      const hidden = all.filter((p) => all.some((q) => q !== p && hides(q.chip, p.pin)));
      expect(hidden, `dots under a face or letters, ${wide} px`).toEqual([]);
    }
  });

  it('keeps every face on the drawing', () => {
    for (const wide of [264, 368]) {
      const { pins, height } = layAtlas(SITES, null, wide);
      for (const { chip } of pins.values()) {
        expect(chip.x).toBeGreaterThan(10);
        expect(chip.x).toBeLessThan(wide - 10);
        expect(chip.y).toBeGreaterThan(10);
        expect(chip.y).toBeLessThan(height - 10);
      }
      expect(height).toBeGreaterThanOrEqual(naturalHeight(wide));
    }
  });

  it.each([
    ['Europe', { lat: 50.1, lon: 8.7 }],
    ['Hawaii', { lat: 21, lon: -157 }],
    ['Mexico City', { lat: 19.4, lon: -99.1 }],
  ])(
    'keeps the island of a listener in %s clear of the key, the kept corner and the faces',
    (_, home) => {
      for (const wide of [264, 272, 304, 320, 328, 344, 368, 520]) {
        const { you, pins, height } = layAtlas(SITES, home, wide);
        if (!you) throw new Error('no island');
        // The island, and the longest name under it (you.css).
        const isle = { left: you.x - 50, right: you.x + 50, top: you.y - 9, bottom: you.y + 28 };
        const keys = keyRoom(wide);
        const key = { left: 0, right: keys.width, top: height - keys.height };
        const corner = { left: wide - 104, right: wide - 52, top: height - keys.below - 56 }; // CORNER
        for (const [what, box] of Object.entries({ key, corner })) {
          const over = isle.left < box.right && isle.right > box.left && isle.bottom > box.top;
          expect(over, `${what}, ${wide} px`).toBe(false);
        }
        expect(isle.left).toBeGreaterThanOrEqual(0);
        for (const { chip } of pins.values()) {
          const near = Math.abs(chip.x - you.x) < 40 && Math.abs(chip.y - you.y) < 24;
          expect(near, `a face, ${wide} px`).toBe(false);
        }
      }
    },
  );

  it('is the same picture whatever order the stations come in', () => {
    const one = layAtlas(SITES, null, 328);
    const two = layAtlas([...SITES].reverse(), null, 328);
    for (const [id, pin] of one.pins) expect(two.pins.get(id)).toEqual(pin);
  });

  it('copes with one station, none, and two in one place', () => {
    expect(layAtlas([], null, 328).pins.size).toBe(0);
    expect(layAtlas(SITES.slice(0, 1), null, 328).pins.size).toBe(1);
    const twins = [
      { id: 'a', lat: 40, lon: -100 },
      { id: 'b', lat: 40, lon: -100 },
    ];
    const { pins, clashes } = layAtlas(twins, null, 328);
    expect(clashes).toBe(0);
    expect(pins.get('a')?.pin).not.toEqual(pins.get('b')?.pin);
  });
});
