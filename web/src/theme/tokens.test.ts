// The look has one source, tokens.css. These hold the shared parts and the deck to it, and
// measure what jsdom can: that type can be read on what it sits on, and that text which is cut to
// its box has room for its tails and accents.
import { describe, expect, it } from 'vitest';
import { contrast, hex, lay, oklch, type Rgb } from './contrast';
import { readCss } from './readCss';
import { stationColours } from './station';

const css = readCss();
const plain = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = plain(css['theme/tokens.css'] ?? '');

/** The stylesheets held to the tokens today. A folder joins the list when it has moved over. */
const HELD = [
  'theme/base.css',
  'theme/parts.css',
  'theme/motion.css',
  'shell/shell.css',
  ...[
    'light',
    'keys',
    'strip',
    'bottom-keys',
    'player',
    'tuning',
    'guide',
    'map',
    'screensaver',
    'wide',
    'last10',
    'more',
    'status',
    'saved',
  ].map((name) => `features/${name}/${name}.css`),
  'features/strip/sleeve.css',
];

const value = (name: string): string => {
  const m = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`tokens.css has no --${name}`);
  const v = (m[1] as string).trim();
  const ref = v.match(/^var\(--([\w-]+)\)$/);
  return ref ? value(ref[1] as string) : v;
};
const colour = (name: string): Rgb => hex(value(name));

/** A colour in `oklch(L C H)`, or every one of them in a gradient. */
const stops = (text: string): Rgb[] =>
  [...text.matchAll(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)].map((m) =>
    oklch(Number(m[1]), Number(m[2]), Number(m[3])),
  );

const HUES = Array.from({ length: 72 }, (_, i) => i * 5);
/** The lowest contrast over every hue a station can have, on every stop of the gradient. */
const worst = (of: (look: ReturnType<typeof stationColours>) => number[]) =>
  Math.min(...HUES.flatMap((hue) => of(stationColours({ hue, lightness: 0.75 }))));

describe('type can be read on what it sits on (WCAG AA)', () => {
  const ink = colour('ink');

  it.each([
    ['ink', 'faceplate'],
    ['ink', 'panel'],
    ['ink', 'paper'],
    ['ink', 'tray'],
    ['ink', 'key-cream'],
    ['ink', 'well-white'],
    ['ink', 'switch-off'],
    ['key-cream', 'red'],
    ['key-cream', 'red-deep'],
    ['ink', 'ok-green'],
    ['ink', 'amber-pale'],
    ['ink', 'red-pale'],
    ['ink-soft', 'faceplate'],
    ['ink-soft', 'panel'],
    ['ink-soft', 'key-cream'],
    ['readout-green', 'well-dark'],
    ['readout-teal', 'well-dark'],
    ['readout-cream', 'well-dark'],
    ['readout-sand', 'well-dark'],
    ['readout-cream', 'well-faded'],
    ['readout-sand', 'well-faded'],
    ['led-amber', 'well-dark'],
    ['readout-green', 'well-faded'],
    ['readout-teal', 'well-faded'],
    ['led-amber', 'well-faded'],
    ['hand-red', 'paper'],
    ['key-cream', 'ink'],
  ])('%s on %s', (type, ground) => {
    expect(contrast(colour(type), colour(ground))).toBeGreaterThanOrEqual(4.5);
  });

  it('ink on a station key of any hue, raised, and in the hollow of a pressed one', () => {
    expect(worst((c) => stops(c.face).map((s) => contrast(ink, s)))).toBeGreaterThanOrEqual(4.5);
    expect(
      // the hollow is the top 7 px, where the gradient has hardly begun
      worst((c) =>
        stops(c.face)
          .slice(0, 1)
          .map((s) => contrast(ink, lay(ink, s, 0.3))),
      ),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("a station's own deep colour on the white logo square and on the strip", () => {
    for (const ground of ['well-white', 'key-cream']) {
      expect(
        worst((c) => stops(c.deep).map((s) => contrast(s, colour(ground)))),
        ground,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a faded key keeps its words, in every tone and hue', () => {
    const faded = colour('ink-faded');
    // the dark keys are laid thinner than the pale ones (parts.css)
    for (const [tone, over] of [
      ['key-cream', 0.35],
      ['well-white', 0.35],
      ['red', 0.18],
      ['ink', 0.18],
    ] as const) {
      expect(
        contrast(faded, lay(colour(tone), colour('faceplate'), over)),
        tone,
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(worst((c) => stops(c.faceFaded).map((s) => contrast(faded, s)))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('the big letters of the sign, warming and dark, and the focus ring (3 to 1)', () => {
    for (const letter of ['sign-letter-warm', 'sign-letter-off']) {
      expect(contrast(colour(letter), colour('sign-unlit')), letter).toBeGreaterThanOrEqual(3);
    }
    for (const ground of ['faceplate', 'tray', 'panel', 'paper', 'key-cream', 'ink']) {
      expect(contrast(colour('focus'), colour(ground)), ground).toBeGreaterThanOrEqual(3);
    }
  });

  it("a key's ink outline against its own lip and side (3 to 1)", () => {
    expect(
      worst((c) => [...stops(c.lip), ...stops(c.side)].map((s) => contrast(ink, s))),
    ).toBeGreaterThanOrEqual(3);
  });
});

describe('the shared parts and the deck take their values from tokens.css', () => {
  it.each(HELD)('%s', (path) => {
    const text = plain(css[path] ?? '');
    expect(text).not.toBe('');
    // #000 in a mask is a stencil, not a colour
    const colours = text
      .replace(/mask:[^;]+;/g, '')
      .match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^)]*\)/gi);
    expect(colours ?? [], 'a colour of its own').toEqual([]);
    const layers = [...text.matchAll(/z-index:\s*(-?\d+)/g)].map((m) => Number(m[1]));
    // up to 4 orders the pieces inside one part; anything over the page is a --z-* layer
    expect(
      layers.filter((z) => z > 4),
      'a layer of its own',
    ).toEqual([]);
    const lines = text.match(/\bborder(?:-(?:top|right|bottom|left))?:\s*[\d.]+px/g);
    expect(lines ?? [], 'a line width that is not rounded to the device').toEqual([]);
  });

  it('asks for no token that does not exist', () => {
    const all = Object.values(css).map(plain).join('\n');
    const made = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    for (const path of HELD) {
      for (const m of plain(css[path] ?? '').matchAll(/var\((--[\w-]+)\s*(,)?/g)) {
        // set from script: a station's colours, and values with a fallback
        if (m[2] || m[1]?.startsWith('--st-')) continue;
        if (['--dx', '--turn', '--light-period', '--dpr', '--keys-count'].includes(m[1] as string))
          continue;
        if (/^--(from|to|over|lean|hop-delay)$/.test(m[1] as string)) continue;
        expect(made.has(m[1] as string), `${path}: ${m[1]}`).toBe(true);
      }
    }
  });
});

describe('text that is cut to its box keeps its tails and accents', () => {
  /** Each face in em: its box above and below the baseline, and how far its glyphs really reach. */
  const FACES = {
    name: { up: 1.16, down: 0.29, reachUp: 1.01, reachDown: 0.22 },
    label: { up: 0.8, down: 0.2, reachUp: 0.88, reachDown: 0.16 },
    hand: { up: 0.96, down: 0.3, reachUp: 0.92, reachDown: 0.27 },
  } as const;

  const SIZE = /var\(--(text-[\w]+)\)|([\d.]+)px/;
  const px = (text: string) => {
    const m = text.match(SIZE);
    return Number.parseFloat(m?.[1] ? value(m[1]) : (m?.[2] ?? '0'));
  };

  /** What is left above and below a line's glyphs inside its box, in em. Negative is cut. */
  function room(face: keyof typeof FACES, lineHeight: number, above = 0, below = 0) {
    const f = FACES[face];
    const half = (lineHeight - (f.up + f.down)) / 2;
    return { above: f.up + half + above - f.reachUp, below: f.down + half + below - f.reachDown };
  }

  it('at the line heights the tokens promise', () => {
    for (const face of ['name', 'label', 'hand'] as const) {
      const r = room(face, Number(value(`lh-${face}-clip`)));
      expect(r.above, `${face}, above`).toBeGreaterThanOrEqual(-0.001);
      expect(r.below, `${face}, below`).toBeGreaterThanOrEqual(-0.001);
    }
  });

  it('would have caught the show line and the Q of WQXR', () => {
    expect(room('name', 0.92).below).toBeLessThan(0);
    expect(room('name', 1).below).toBeLessThan(0);
  });

  it.each(HELD)('%s', (path) => {
    for (const m of plain(css[path] ?? '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selector = '', body = ''] = m;
      if (!/overflow:\s*(hidden|clip)/.test(body)) continue;
      if (!/text-overflow|line-clamp/.test(body)) continue;
      const font = body.match(/font:\s*\d+\s+([^/;]+)\/\s*([^;]+?)\s+var\(--font-(\w+)\)/);
      const ownHeight = body.match(/line-height:\s*([^;]+);/)?.[1];
      if (!font && !ownHeight) continue;
      const face = (font?.[3] ?? 'label') as keyof typeof FACES;
      const size = px(font?.[1] ?? body.match(/font-size:\s*([^;]+);/)?.[1] ?? '16px');
      const height = (ownHeight ?? font?.[2] ?? '1').trim();
      const token = height.match(/^var\(--([\w-]+)\)$/)?.[1];
      const line = height.endsWith('px')
        ? Number.parseFloat(height) / size
        : Number(token ? value(token) : height);
      // what is added to the em, as in `calc(0.075em + 1px)`, is spare: Android rounds a font's height
      const pad = body
        .replace(/calc\(([\d.]+em) \+ (?:[\d.]+px|var\(--spare\))\)/g, '$1')
        .match(/padding-block:\s*([\d.]+)em(?:\s+([\d.]+)em)?/);
      // a box with a height of its own is a frame round several lines, not a line cut to itself
      if (/(^|\s)height:/.test(body)) continue;
      const above = Number(pad?.[1] ?? 0);
      const r = room(face, line, above, Number(pad?.[2] ?? above));
      expect(r.above, `${selector.trim()}: accents`).toBeGreaterThanOrEqual(-0.011);
      expect(r.below, `${selector.trim()}: tails`).toBeGreaterThanOrEqual(-0.011);
    }
  });
});

describe('the foot of a key stays where it is', () => {
  const parts = plain(css['theme/parts.css'] ?? '');
  const rules = [...parts.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: (m[1] as string).trim(),
    body: m[2] as string,
  }));
  const px = (text: string | undefined) =>
    Number.parseFloat(text?.match(/([\d.]+)px/)?.[1] ?? 'NaN');

  it('goes down less than its own depth, at every depth', () => {
    const of = (body: string, name: string) =>
      body.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1];
    const base = rules.find((r) => r.selector === '.key')?.body ?? '';
    for (const depth of ['tall', 'deep', 'low', 'flat']) {
      const own = rules.find((r) => r.selector === `.key[data-depth="${depth}"]`)?.body ?? '';
      const get = (name: string) => of(own, name) ?? of(base, name) ?? '';
      const room = px(value(get('d').replace(/^var\(--([\w-]+)\)$/, '$1')));
      expect(room, depth).toBeGreaterThan(0);
      for (const way of ['press-y', 'latch-y'])
        expect(px(get(way)), `${depth} ${way}`).toBeLessThan(room);
    }
  });

  it('moves the face only by --y, which the side that shows makes up for', () => {
    for (const { selector, body } of rules) {
      if (!/^\.key(?![\w-])[^ ]*$/.test(selector) || !/translate|[;\s]top:|margin-top/.test(body))
        continue;
      expect(body, selector).toMatch(/transform: translateY\(var\(--y\)\)/);
      expect(body, selector).toMatch(/box-shadow: var\(--side\)/);
    }
  });
});

describe('a font that is still on its way changes no size', () => {
  const fonts = plain(css['theme/fonts.css'] ?? '');
  const faces = [...fonts.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1] as string);

  it.each([
    ['name', 'Bagel Fallback'],
    ['label', 'VT323 Fallback'],
    ['hand', 'Caveat Fallback'],
  ])('--font-%s falls back to %s, a device font given the same box', (token, family) => {
    expect(value(`font-${token}`)).toContain(`"${family}"`);
    const face = faces.find((f) => f.includes(`"${family}"`)) ?? '';
    for (const prop of ['size-adjust', 'ascent-override', 'descent-override', 'line-gap-override'])
      expect(face, prop).toMatch(new RegExp(`${prop}:\\s*[\\d.]+%`));
  });

  it('shows words at once, in every face', () => {
    for (const face of faces.filter((f) => f.includes('url(')))
      expect(face).toMatch(/font-display: swap/);
  });
});
