import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { landIn, roughShore, sections, thin, townsIn, unpack } from './land';
import { CHAPEL_HILL, spotOf } from './places';

const packed = readFileSync(`${import.meta.dirname}/land.txt`, 'utf8');

describe('the packed land', () => {
  it('reads steps with a minus for their space, on a grid of 150 m', () => {
    expect(unpack('10 20 5-3-2 4\n1 1\n')).toEqual([[1.5, 3, 2.25, 2.55, 1.95, 3.15]]);
  });

  it('has every layer, and towns of over 200,000 people only', () => {
    const parts = sections(packed);
    for (const layer of ['coast', 'borders', 'lakes', 'rivers', 'interstate', 'federal', 'state']) {
      expect(unpack(parts.get(layer) ?? '').length, layer).toBeGreaterThan(20);
    }
    const towns = townsIn(parts.get('towns') ?? '');
    expect(towns.length).toBeGreaterThan(150);
    expect(Math.min(...towns.map((t) => t.people))).toBeGreaterThanOrEqual(200);
    expect(towns[0]?.name).toBe('New York');
  });

  it('lies where the page puts its stations', () => {
    const town = townsIn(sections(packed).get('towns') ?? '').find((t) => t.name === 'Seattle');
    const at = spotOf(47.61, -122.33);
    expect(Math.hypot((town?.x ?? 0) - at.x, (town?.y ?? 0) - at.y)).toBeLessThan(12);
  });
});

describe('fewer points', () => {
  it('keeps the ends and what sticks out', () => {
    expect(thin([0, 0, 1, 0.1, 2, 0, 3, 5, 4, 0], 1)).toEqual([0, 0, 2, 0, 3, 5, 4, 0]);
  });
});

describe('land or sea', () => {
  it('knows the square it is in, and the nearest side from outside', () => {
    const by = landIn([[0, 0, 100, 0, 100, 100, 0, 100]]);
    expect(by(50, 50, 0)).toEqual({ x: 50, y: 50 });
    expect(by(110, 50, 10)).toBeNull();
    const found = by(130, 50, 200);
    expect(found?.x).toBeLessThan(100);
  });

  it('has the maps own shore until the roads come', () => {
    const by = roughShore();
    expect(by(CHAPEL_HILL.x, CHAPEL_HILL.y, 0)).not.toBeNull();
    const atlantic = spotOf(33, -68);
    expect(by(atlantic.x, atlantic.y, 100)).toBeNull();
  });
});
