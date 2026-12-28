import type { CSSProperties } from 'react';
import type { Look } from '../api';
import { oklch } from './contrast';

/**
 * What a station says about its own look: the `hue` (0 to 360) and `lightness` (0 to 1) that
 * `/api/now` sends in each row's `look`. Every colour of a station is made from these two
 * numbers (docs/design/tokens.md, "Colours made from a station's hue"), never from its name.
 *
 * A station's whole `look` (the data layer's `Look`) goes straight in: `stationStyle(station.look)`.
 * A station with no look (`null`) gets a neutral cream, so a key is never colourless or broken.
 */
export type StationLook = Pick<Look, 'hue' | 'lightness' | 'white'>;

export interface StationColours {
  /** The key's face: a gradient from pale to full. */
  face: string;
  /** The same face on a key that is faded: the hue is still there, most of the colour is not. */
  faceFaded: string;
  /** The bright edge under the key's face. */
  lip: string;
  /** The key's side (its depth). */
  side: string;
  /** Type on a white well (the logo square, a progress bar's fill). */
  deep: string;
  /** The light and the map rings. */
  neon: string;
  /** The light's near glow. */
  glow: string;
  /** The light's far halo. */
  halo: string;
  /** The light's bright rim. */
  rim: string;
  /** The light's tube: lit centre, neon, then deep edge. */
  sign: string;
  /** A pale wash of the hue (the strip's stripes while tuning). */
  wash: string;
}

const round = (n: number, places = 3) => Number(n.toFixed(places));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** A hue is an angle: any number is fine, and a missing or odd one is the middle of nowhere (0). */
const hueOf = (h: number) => (Number.isFinite(h) ? round(((h % 360) + 360) % 360, 2) : 0);
const lightOf = (l: number) => (Number.isFinite(l) ? clamp(l, 0.3, 0.95) : 0.75);

/** What a station with no look wears: cream plastic and an unlit sign. */
export const NEUTRAL_COLOURS: StationColours = {
  face: 'var(--key-cream)',
  faceFaded: 'color-mix(in srgb, var(--key-cream) 35%, var(--faceplate))',
  lip: 'var(--key-cream)',
  side: 'var(--key-cream-side)',
  deep: 'var(--ink)',
  neon: 'var(--led-off)',
  glow: 'transparent',
  halo: 'transparent',
  rim: 'var(--sign-rim)',
  sign: 'var(--sign-unlit)',
  wash: 'var(--panel)',
};

/**
 * The local station's (#38): white, since nobody picked it. The colour of a chosen station is that
 * station's alone, so this one has none: its light is the warm white of a bulb.
 */
export const WHITE_COLOURS: StationColours = {
  face: 'linear-gradient(#fff, #fbfbfa 55%, #eeedea)',
  faceFaded: '#f4f2ee',
  lip: '#cfcac4',
  side: '#a9a29d',
  deep: 'var(--ink)',
  neon: '#fff7ea',
  glow: 'rgb(255 247 234 / .95)',
  halo: 'rgb(255 238 214 / .6)',
  rim: 'rgb(255 255 255 / .9)',
  sign: 'radial-gradient(circle at 50% 30%, #fff, #fff6e6 58%, #d8c8ac)',
  wash: '#fff',
};

/** The colours of one station, as CSS colour strings (oklch). `null` is the neutral cream. */
export function stationColours(look: StationLook | null | undefined): StationColours {
  if (!look) return NEUTRAL_COLOURS;
  if (look.white) return WHITE_COLOURS;
  const h = hueOf(look.hue);
  const L = lightOf(look.lightness);
  const neon = `oklch(${L} 0.26 ${h})`;
  return {
    face: `linear-gradient(oklch(0.91 0.09 ${h}), oklch(0.85 0.13 ${h}) 45%, oklch(0.79 0.14 ${h}))`,
    faceFaded: `linear-gradient(oklch(0.91 0.035 ${h}), oklch(0.86 0.05 ${h}))`,
    lip: `oklch(0.68 0.15 ${h})`,
    side: `oklch(0.56 0.15 ${h})`,
    deep: `oklch(0.45 0.17 ${h})`,
    neon,
    glow: `oklch(${round(L + 0.04, 2)} 0.27 ${h} / .95)`,
    halo: `oklch(${L} 0.25 ${h} / .5)`,
    rim: `oklch(0.96 0.07 ${h} / .9)`,
    sign: `radial-gradient(circle at 50% 30%, oklch(${Math.min(0.95, round(L + 0.2, 2))} 0.13 ${h}), ${neon} 58%, oklch(${round(L - 0.13, 2)} 0.25 ${h}))`,
    wash: `oklch(0.94 0.07 ${h})`,
  };
}

/**
 * The same colours as CSS custom properties, to put in a `style` prop. Everything under that
 * element can then use `var(--st-face)`, `var(--st-neon)` and so on.
 *
 *   <div style={stationStyle(station.look)}>...</div>
 */
export function stationStyle(look: StationLook | null | undefined): CSSProperties {
  const c = stationColours(look);
  return {
    '--st-face': c.face,
    '--st-face-faded': c.faceFaded,
    '--st-lip': c.lip,
    '--st-side': c.side,
    '--st-deep': c.deep,
    '--st-neon': c.neon,
    '--st-glow': c.glow,
    '--st-halo': c.halo,
    '--st-rim': c.rim,
    '--st-sign': c.sign,
    '--st-wash': c.wash,
  } as CSSProperties;
}

/**
 * A station's key face as one flat colour in words any browser knows, for the card on a TV too old to
 * read oklch() (#482).
 */
export function plainColour(look: StationLook | null | undefined): string | undefined {
  if (!look) return undefined;
  if (look.white) return '#fff';
  const [r, g, b] = oklch(0.85, 0.13, hueOf(look.hue)).map((v) => Math.round(v * 255));
  return `rgb(${r}, ${g}, ${b})`;
}
