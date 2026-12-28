// Only the stations have colour (#228, Miles's pick): a colour you see means that station. So a
// colour of the page's own is either a neutral, or far from every colour a station of any hue could
// be. That is measured here, and a new station never needs checking against the page.
// A picture that is not the page's own (a station's logo, the cover of a record, #239) is no page colour;
// the frame round it is.
// The words of the rule: docs/design/tokens.md, "Only the stations have colour".
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hex, lay, oklch, type Rgb } from './contrast';
import { readCss } from './readCss';
import { stationColours } from './station';

/** OKLab chroma under this is a neutral: the creams, the tray, ink. */
const NEUTRAL = 0.07;
/** OKLab distance times 100 that a colour keeps from every part of every station. */
const FAR = 15;

/** Lightness, green to red, blue to yellow. */
function oklab([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r, g, b].map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Every filled part and light of a station, at every hue and at the lightness stations use. */
const STATIONS = Array.from({ length: 360 }, (_, hue) =>
  [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9].flatMap((lightness) => {
    const c = stationColours({ hue, lightness });
    const text = [c.face, c.lip, c.side, c.neon, c.glow, c.halo].join(' ');
    return [...text.matchAll(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)/g)].map((m) =>
      oklab(oklch(Number(m[1]), Number(m[2]), Number(m[3]))),
    );
  }),
).flat();

const measure = (colour: Rgb) => {
  const lab = oklab(colour);
  return {
    chroma: Math.hypot(lab[1], lab[2]),
    distance:
      100 *
      Math.min(...STATIONS.map((p) => Math.hypot(p[0] - lab[0], p[1] - lab[1], p[2] - lab[2]))),
  };
};
const allowed = (colour: Rgb) => {
  const { chroma, distance } = measure(colour);
  return chroma < NEUTRAL || distance >= FAR;
};

const plain = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const css = Object.fromEntries(
  Object.entries(readCss()).map(([path, text]) => [path, plain(text)]),
);
const tokens = css['theme/tokens.css'] ?? '';

/**
 * The colours the rule does not count: small, and they mean the same thing on every station. Each
 * may only be used for what it is, so that none of them turns up as the colour of a key.
 */
const NOT_COUNTED: Record<string, (property: string, selector: string) => boolean> = {
  // lamps (the listener's glowing dot on the maps is one, `.you`), a lit window, and the words a lamp's amber writes in a dark readout
  'led-green': (_, selector) => /\.led\b|lamp/.test(selector),
  'led-amber': (_, selector) =>
    /\.led\b|lamp|^\.you$|tune-pip|stkey-note|stkey-song|saver-crawl/.test(selector),
  'led-red': (_, selector) => /\.led\b|lamp|guide-now/.test(selector),
  // words on the dark readouts, and the lock's small screen that gleams
  'readout-green': (property, selector) => property === 'color' || /lock/.test(selector),
  'readout-teal': (property) => property === 'color',
  // the keyboard's focus ring
  focus: (property) => property === 'outline',
};

/** A keyframe's `0%` says nothing: it goes by the name of its animation. */
const named = (text: string) =>
  text.replace(
    /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g,
    (_, name: string, stops: string) => stops.replace(/([^{}]+)\{/g, `${name} $1{`),
  );

/** Every declaration of every stylesheet but tokens.css, with the selector it stands under. */
const declarations = Object.entries(css)
  .filter(([path]) => path !== 'theme/tokens.css')
  .flatMap(([path, text]) =>
    [...named(text).matchAll(/([^{}]+)\{([^{}]*)(?=\})/g)].flatMap(([, selector = '', body = '']) =>
      body.split(';').flatMap((line) => {
        const m = line.match(/^\s*([\w-]+)\s*:([\s\S]*)$/);
        return m
          ? [{ path, selector: selector.trim(), property: m[1] as string, value: m[2] as string }]
          : [];
      }),
    ),
  );

describe('only the stations have colour', () => {
  it('measures what the drawing measured (docs/design/drawings/228-station-colours)', () => {
    expect(measure(hex('#6b1a1f')).distance).toBeCloseTo(20.8, 0); // Stop
    expect(measure(hex('#33090d')).distance).toBeCloseTo(35.1, 0); // its side
    expect(allowed(hex('#ff6a4d'))).toBe(false); // the Stop it replaced, KUTX's own light
    expect(allowed(hex('#8fe3d6'))).toBe(false); // a teal Guide key
    expect(allowed(hex('#fff8e6'))).toBe(true); // cream
  });

  const colours = [...tokens.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6}|rgb\([^)]*\))\s*;/gi)].map(
    ([, name = '', value = '']) => {
      if (value.startsWith('#')) return [name, hex(value)] as const;
      const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
      // a shade or a light is seen on what it lies on
      return [name, lay([r / 255, g / 255, b / 255], hex('#efe2c4'), a)] as const;
    },
  );

  it.each(colours.filter(([name]) => !(name in NOT_COUNTED)))(
    '--%s is a neutral, or far from every station there could be',
    (name, colour) => {
      const { chroma, distance } = measure(colour);
      expect(
        chroma < NEUTRAL || distance >= FAR,
        `--${name} looks like a station: chroma ${chroma.toFixed(3)}, ${distance.toFixed(1)} from the nearest. Make it a neutral, or ${FAR} away.`,
      ).toBe(true);
    },
  );

  it('uses the colours it does not count only for what they are', () => {
    const wrong = declarations.filter(({ property, selector, value }) =>
      [...value.matchAll(/var\(--([\w-]+)/g)].some(([, name = '']) => {
        const may = NOT_COUNTED[name];
        return may !== undefined && !may(property, selector);
      }),
    );
    expect(wrong.map((d) => `${d.path}: ${d.selector} { ${d.property} }`)).toEqual([]);
  });

  it('keeps the one colour it has for Stop', () => {
    const wrong = declarations.filter(
      ({ selector, value }) =>
        /var\(--red(-deep)?\)/.test(value) && selector !== '.key[data-tone="red"]',
    );
    expect(wrong.map((d) => `${d.path}: ${d.selector}`)).toEqual([]);
  });

  /** The page's own source, without its comments and tests. */
  const src = join(import.meta.dirname, '..');
  const source = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((p) => /\.(tsx?|css)$/.test(p) && !/\.test\.|^api\/fixtures\//.test(p))
    .map((path) => {
      const text = plain(readFileSync(join(src, path), 'utf8')).replace(/^\s*\/\/.*$/gm, '');
      return [path, text] as const;
    });

  it('gives a key the red of Stop only where the key is Stop', () => {
    const keys = source.filter(([, text]) =>
      /<Key(Link)?\b[\s\S]{0,200}?tone=[^\n]*'?\bred\b/.test(text),
    );
    expect(keys.map(([path]) => path).sort()).toEqual([
      'features/auth/index.tsx',
      'features/bottom-keys/StopKey.tsx',
      'features/player/bench.tsx',
      'theme/bench.tsx',
    ]);
  });

  /** Where a colour may be written out: a station's colours, and drawings, which are pictures. */
  const PICTURES = [
    /^theme\/(tokens\.css|station\.ts|contrast\.ts)$/,
    /^features\/keys\/Tree\.tsx$/,
    /^features\/map\/(SantaHat\.(tsx|css)|index\.tsx)$/, // index: the thin line from a station
    /^features\/screensaver\/(faces\/.*|words\.ts)$/, // words: the rainbow, the rule's one exception
    /^features\/screensaver\/needs\.ts$/, // draws nothing: it asks a browser what it can read
    /^features\/player\/tabIcon\.ts$/, // the tab's icon (#254), drawn like the app's own
    /bench\.css$/,
  ];

  it('writes no colour of its own outside tokens.css', () => {
    const wrong = source
      .filter(([path]) => !PICTURES.some((p) => p.test(path)))
      .flatMap(([path, text]) =>
        // #000 in a mask is a stencil, not a colour
        (
          text
            .replace(/mask:[^;]+;/g, '')
            .match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|\b(?:rgba?|hsla?|oklch|oklab)\(/gi) ?? []
        ).map((found) => `${path}: ${found}`),
      );
    expect(wrong).toEqual([]);
  });
});
