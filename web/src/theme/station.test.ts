import { describe, expect, it } from 'vitest';
import { NEUTRAL_COLOURS, stationColours, stationStyle } from './station';

describe('station colours', () => {
  it('follow docs/design/tokens.md, from hue and lightness alone', () => {
    const c = stationColours({ hue: 28, lightness: 0.74 });
    expect(c.face).toBe(
      'linear-gradient(oklch(0.91 0.09 28), oklch(0.85 0.13 28) 45%, oklch(0.79 0.14 28))',
    );
    expect(c.lip).toBe('oklch(0.68 0.15 28)');
    expect(c.side).toBe('oklch(0.56 0.15 28)');
    expect(c.deep).toBe('oklch(0.45 0.17 28)');
    expect(c.neon).toBe('oklch(0.74 0.26 28)');
    expect(c.glow).toBe('oklch(0.78 0.27 28 / .95)');
    expect(c.halo).toBe('oklch(0.74 0.25 28 / .5)');
    expect(c.rim).toBe('oklch(0.96 0.07 28 / .9)');
  });

  it('give two stations with the same look the same colours, whatever they are called', () => {
    expect(stationColours({ hue: 195, lightness: 0.78 })).toEqual(
      stationColours({ hue: 195, lightness: 0.78 }),
    );
    expect(stationColours({ hue: 195, lightness: 0.78 })).not.toEqual(
      stationColours({ hue: 225, lightness: 0.7 }),
    );
  });

  it('keep a hue an angle and a lightness in range, and survive a missing value', () => {
    expect(stationColours({ hue: 380, lightness: 0.8 }).side).toBe('oklch(0.56 0.15 20)');
    expect(stationColours({ hue: -10, lightness: 0.8 }).side).toBe('oklch(0.56 0.15 350)');
    expect(stationColours({ hue: 100, lightness: 5 }).neon).toBe('oklch(0.95 0.26 100)');
    expect(stationColours({ hue: Number.NaN, lightness: Number.NaN }).neon).toBe(
      'oklch(0.75 0.26 0)',
    );
  });

  it('are a neutral cream when the station has no look', () => {
    expect(stationColours(null)).toBe(NEUTRAL_COLOURS);
    expect(stationColours(undefined)).toBe(NEUTRAL_COLOURS);
    expect((stationStyle(null) as Record<string, string>)['--st-face']).toBe('var(--key-cream)');
  });

  it('become custom properties for a style prop', () => {
    const style = stationStyle({ hue: 88, lightness: 0.85 }) as Record<string, string>;
    expect(Object.keys(style).sort()).toEqual(
      [
        '--st-deep',
        '--st-face',
        '--st-face-faded',
        '--st-glow',
        '--st-halo',
        '--st-lip',
        '--st-neon',
        '--st-rim',
        '--st-side',
        '--st-sign',
        '--st-wash',
      ].sort(),
    );
    expect(style['--st-neon']).toBe('oklch(0.85 0.26 88)');
  });
});
