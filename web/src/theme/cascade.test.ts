// A feature's CSS must be heavier than the theme part it restyles.
//
// `<Well className="stkey-logo" />` is one element with two classes. `.stkey-logo { padding: 0 }`
// and `.well { padding: 1px 5px }` weigh the same, so the one that comes later in the stylesheet
// wins, and the built page orders its stylesheets differently from the dev server. In the dev
// server the feature won; in the build the theme did, and the logos came out as specks. The same
// thing quietly cost the strip's and the screensaver's logo colour and the map panel's padding.
//
// This reads the source (no browser): for every theme part a feature draws with a class of its own
// (`<Well className="x">`), and for every feature rule that names a theme class itself, each
// property the feature sets that the theme part also sets must be set by a strictly heavier
// selector. It cannot see a className built at run time (a template or a variable); those need a
// look in the built page (`npm run build`, then preview it) when they are added.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');

/** The theme parts a feature can put a className on, and the class each one always carries. */
const PARTS: Record<string, string> = {
  Key: 'key',
  KeyLink: 'key',
  Panel: 'panel',
  Well: 'well',
  Readout: 'readout',
  Led: 'led',
};

type Weight = [number, number, number];

interface Rule {
  file: string;
  selector: string;
  decls: Map<string, string>;
}

const walk = (dir: string, ext: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith(ext))
    .map((f) => join(dir, f));

/** Style rules of a stylesheet, one per selector in a list, looking inside @media and @supports. */
function parseRules(css: string, file: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  const read = (from: number, to: number) => {
    let i = from;
    while (i < to) {
      const open = text.indexOf('{', i);
      if (open < 0 || open >= to) return;
      let depth = 1;
      let j = open + 1;
      while (j < to && depth > 0) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const head = text.slice(i, open).trim();
      const body = text.slice(open + 1, j - 1);
      if (/^@(media|supports|layer|container)\b/.test(head)) {
        read(open + 1, j - 1);
      } else if (!head.startsWith('@')) {
        const decls = new Map<string, string>();
        for (const part of body.split(';')) {
          const colon = part.indexOf(':');
          if (colon < 0) continue;
          decls.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
        }
        for (const selector of head.split(/,(?![^(]*\))/)) {
          rules.push({ file, selector: selector.trim(), decls });
        }
      }
      i = j;
    }
  };
  read(0, text.length);
  return rules;
}

/** Specificity of a selector: [ids, classes + attributes + pseudo-classes, elements]. */
function weight(selector: string): Weight {
  const s = selector
    .replace(/:where\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '.a')
    .replace(/::[\w-]+/g, ' x');
  const ids = (s.match(/#[\w-]+/g) ?? []).length;
  const classes = (s.match(/\.[\w-]+/g) ?? []).length + (s.match(/:(?!:)[\w-]+/g) ?? []).length;
  const elements = (
    s.replace(/[.#:][\w-]+(\([^)]*\))?/g, ' ').match(/(^|[\s>+~])[a-z][\w-]*/gi) ?? []
  ).length;
  return [ids, classes, elements];
}

const heavier = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** `padding-top` and `padding` are one thing for this purpose. */
const family = (prop: string) =>
  /^flex-(direction|wrap|flow)$/.test(prop)
    ? prop
    : prop.replace(
        /^(padding|margin|border|font|background|flex|overflow|gap|inset|outline|transition|animation)(-.*)?$/,
        '$1',
      );

/** The last compound of a selector (the element it styles), and whether anything comes before it. */
function lastCompound(selector: string): { compound: string; alone: boolean } {
  const parts = selector.split(/\s*[>+~]\s*|\s+(?![^[]*\])(?![^(]*\))/).filter(Boolean);
  return { compound: parts[parts.length - 1] ?? '', alone: parts.length === 1 };
}

const classesOf = (compound: string) =>
  [...compound.replace(/\[[^\]]*\]/g, '').matchAll(/\.([\w-]+)/g)].map((m) => m[1] as string);

const attrsOf = (compound: string) =>
  [...compound.matchAll(/\[data-(tone|depth|font|stack)="([^"]+)"\]/g)].map(
    (m) => [m[1], m[2]] as const,
  );

const hasPseudoClass = (compound: string) =>
  /:(?!:)[\w-]+/.test(compound.replace(/\[[^\]]*\]/g, ''));

interface Use {
  file: string;
  part: string;
  classes: string[];
  props: Map<string, string>;
}

/** `<Well tone="white" className="a b">`: every use of a theme part that names classes of its own. */
function usesIn(source: string, file: string): Use[] {
  const uses: Use[] = [];
  for (const m of source.matchAll(/<(Key|KeyLink|Panel|Well|Readout|Led)\b/g)) {
    let i = (m.index ?? 0) + m[0].length;
    let depth = 0;
    const start = i;
    while (i < source.length) {
      const ch = source[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) break;
      i++;
    }
    const tag = source.slice(start, i);
    const cn = /className="([^"]+)"/.exec(tag);
    if (!cn) continue;
    const props = new Map<string, string>();
    for (const p of tag.matchAll(/\b(tone|depth|font)="([^"]+)"/g))
      props.set(p[1] as string, p[2] as string);
    if (/\bstack\b(?!=)/.test(tag)) props.set('stack', 'true');
    uses.push({
      file,
      part: m[1] as string,
      classes: (cn[1] as string).split(/\s+/),
      props,
    });
  }
  return uses;
}

const themeRules = walk(join(SRC, 'theme'), '.css').flatMap((f) =>
  parseRules(readFileSync(f, 'utf8'), f.slice(SRC.length + 1)),
);
const featureRules = walk(join(SRC, 'features'), '.css').flatMap((f) =>
  parseRules(readFileSync(f, 'utf8'), f.slice(SRC.length + 1)),
);
const featureUses = walk(join(SRC, 'features'), '.tsx')
  .filter((f) => !f.endsWith('.test.tsx') && !f.endsWith('bench.tsx'))
  .flatMap((f) => usesIn(readFileSync(f, 'utf8'), f.slice(SRC.length + 1)));

/** The theme rules that style a part's own element, for the tone and depth the use asks for. */
function partRules(themeClass: string, props: Map<string, string>): Rule[] {
  return themeRules.filter((r) => {
    const { compound, alone } = lastCompound(r.selector);
    if (!alone || hasPseudoClass(compound)) return false;
    if (!classesOf(compound).includes(themeClass)) return false;
    // `.well[data-tone="white"]` only applies to a white Well, `.key[data-font="label"]` to a label key
    return attrsOf(compound).every(([k, v]) => props.get(k as string) === v);
  });
}

/**
 * Losses found in the built page that belong to a feature someone else is editing right now. Each
 * one is named here so that the test says so instead of passing quietly; fix it in its own feature
 * (make the selector heavier, as `.well.stkey-logo[data-tone="white"]` is) and delete the entry.
 */
const KNOWN: string[] = [
  // the strip's logo: its drawn mark comes out ink instead of the station's deep colour
  'features/strip/strip.css: ".strip-logo.well" sets color',
];

function problems(): string[] {
  const out: string[] = [];
  const check = (rule: Rule, theme: Rule[]) => {
    for (const t of theme) {
      for (const [prop, value] of rule.decls) {
        const clash = [...t.decls].find(([p]) => family(p) === family(prop));
        if (!clash || clash[1] === value) continue;
        if (heavier(weight(rule.selector), weight(t.selector)) <= 0) {
          out.push(
            `${rule.file}: "${rule.selector}" sets ${prop}, but "${t.selector}" (${t.file}) sets ${clash[0]} at the same weight or heavier`,
          );
        }
      }
    }
  };
  for (const use of featureUses) {
    const themeClass = PARTS[use.part] as string;
    const theme = partRules(themeClass, use.props);
    for (const rule of featureRules) {
      const { compound } = lastCompound(rule.selector);
      if (use.classes.some((c) => classesOf(compound).includes(c))) check(rule, theme);
    }
  }
  // A feature rule that names the theme class itself (".bottom-keys > .key") must beat the part too.
  for (const rule of featureRules) {
    const { compound } = lastCompound(rule.selector);
    for (const themeClass of new Set(Object.values(PARTS))) {
      if (classesOf(compound).includes(themeClass) && !hasPseudoClass(compound)) {
        check(rule, partRules(themeClass, new Map()));
      }
    }
  }
  return [...new Set(out)];
}

describe('a feature restyles a theme part with a heavier selector', () => {
  it('finds the theme and the feature stylesheets and the parts they use', () => {
    expect(themeRules.length).toBeGreaterThan(20);
    expect(featureRules.length).toBeGreaterThan(50);
    expect(featureUses.some((u) => u.part === 'Well' && u.classes.includes('stkey-logo'))).toBe(
      true,
    );
  });

  it('weighs selectors like a browser', () => {
    expect(weight('.well')).toEqual([0, 1, 0]);
    expect(weight('.well.stkey-logo[data-tone="white"]')).toEqual([0, 3, 0]);
    expect(weight('.bottom-keys > .key')).toEqual([0, 2, 0]);
    expect(weight('.a .b:hover::before')).toEqual([0, 3, 1]);
  });

  it('would have caught the logo square: a lone class loses to .well', () => {
    const uses = usesIn('<Well tone="white" className="stkey-logo">', 'x.tsx');
    expect(uses).toHaveLength(1);
    const feature = parseRules('.stkey-logo { padding: 0; }', 'x.css')[0] as Rule;
    const theme = parseRules('.well { padding: 1px 5px; }', 't.css')[0] as Rule;
    expect(heavier(weight(feature.selector), weight(theme.selector))).toBeLessThanOrEqual(0);
    const fixed = parseRules(
      '.well.stkey-logo[data-tone="white"] { padding: 0; }',
      'x.css',
    )[0] as Rule;
    expect(heavier(weight(fixed.selector), weight(theme.selector))).toBeGreaterThan(0);
  });

  it('holds across every feature', () => {
    expect(problems().filter((p) => !KNOWN.some((k) => p.startsWith(k)))).toEqual([]);
  });

  it('lists a known loss only while it is still lost', () => {
    // When the strip's owner fixes it, this fails until the entry is deleted from KNOWN.
    for (const known of KNOWN)
      expect(
        problems().some((p) => p.startsWith(known)),
        known,
      ).toBe(true);
  });
});
