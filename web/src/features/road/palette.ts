// The page's own colours for a canvas, which cannot read them from a style sheet: the tokens as they stand
// (theme/tokens.css), and the land's two mixed from them as the signal map mixes its own (map/land.css).

export interface Palette {
  ink: string;
  cream: string;
  ground: string;
  water: string;
}

const channels = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) || 0) as [number, number, number];

/** So much of one colour in another, as `color-mix(in srgb, ...)` has it. */
export function mix(one: string, part: number, other: string): string {
  const [a, b] = [channels(one), channels(other)];
  const mixed = a.map((v, i) => Math.round(v * part + (b[i] ?? 0) * (1 - part)));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function paletteOf(el: Element): Palette {
  const style = getComputedStyle(el);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    ink: token('--ink'),
    cream: token('--key-cream'),
    ground: mix(token('--faceplate'), 0.45, token('--tray')),
    water: token('--panel'),
  };
}
