// Contrast by the WCAG formula, for the tests that hold the palette to it (tokens.test.ts). The page
// takes only `oklch` from here, for the card on a TV too old to read oklch() itself (#482): so nothing
// in this file may be newer than Chrome 90.

export type Rgb = readonly [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export const hex = (value: string): Rgb =>
  [1, 3, 5].map((i) => Number.parseInt(value.slice(i, i + 2), 16) / 255) as unknown as Rgb;

/** An oklch() colour as a screen that only has sRGB shows it (each channel cut to its range). */
export function oklch(l: number, c: number, hue: number): Rgb {
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((v) => fromLinear(Math.min(1, Math.max(0, v)))) as unknown as Rgb;
}

const luminance = (c: Rgb) => {
  const [r, g, b] = c.map(toLinear) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** 1 (the same) to 21 (black on white). */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `over` laid on `under` at an opacity, as color-mix(in srgb, over 45%, under) and rgb(... / .45) do. */
export const lay = (over: Rgb, under: Rgb, part: number): Rgb =>
  over.map((v, i) => v * part + (under[i] as number) * (1 - part)) as unknown as Rgb;
