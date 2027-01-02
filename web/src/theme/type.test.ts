// The page's lettering is a few named styles (tokens.css; docs/design/tokens.md, "Type"). This
// reads the source and fails on a size, a face, a line height or a letter spacing set any other way. A new one is either one of the
// styles or a line in EXCEPTIONS with the reason it cannot be.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXT_STYLES } from './type';

const SRC = join(import.meta.dirname, '..');
const read = (file: string) =>
  readFileSync(join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const files = (ext: string) =>
  readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith(ext));

/** What may be written without being listed. */
const ALLOWED: Record<string, RegExp> = {
  font: /^(var\(--type-[a-z-]+\)|inherit)$/,
  'font-size': /^(var\(--size-[a-z-]+\)|inherit)$/,
  'font-family': /^inherit$/,
  'line-height': /^(var\(--lh-[a-z-]+\)|inherit|normal|1|0)$/,
  'letter-spacing': /^(var\(--ls-[a-z-]+\)|inherit|normal)$/,
};

const ZOOMED =
  'A page zoomed to 150% and more (under 300 px wide): the browser draws every px that much larger, so a word that must fit is fewer of them';

// "file | selector | declaration", by why it is not one of the styles.
const EXCEPTIONS: Record<string, string[]> = {
  "The password's dots, at the heading's size": [
    'features/auth/auth.css | .lock-field | font: 400 var(--size-heading) / var(--lh-label-clip) var(--font-label)',
  ],
  "A host's name in the pen, sized against the screensaver line it stands in": [
    'features/screensaver/screensaver.css | .saver-lines .saver-host | font-family: var(--font-hand)',
    'features/screensaver/screensaver.css | .saver-lines .saver-host | font-size: 1.2em',
  ],
  'The three letters that stand in for a logo: a mark sized to its square, not a word': [
    'features/keys/keys.css | .stkey-mark | font: 400 9px / 1 var(--font-name)',
    'features/keys/keys.css | .stkey-mark | letter-spacing: -0.4px',
    'features/keys/keys.css | .stkey-mark[data-len="3"] | font-size: 8px',
    'features/keys/keys.css | .key.stkey .stkey-mark[data-len="3"] | font-size: 6.5px',
    'features/keys/keys.css | .keys-tray[data-size="big"] .stkey-mark | font-size: calc(var(--logo-most) * 0.38)',
    'features/screensaver/screensaver.css | .well.saver-logo[data-tone="white"] | font: 400 11px / 1 var(--font-name)',
    'features/strip/strip.css | .well.strip-logo[data-tone="white"] | font: 400 calc(var(--box) * 0.36) / 1 var(--font-name)',
  ],
  'A station key sizes its name, city and song from the room it has': [
    'features/keys/keys.css | .stkey-name | font-size: clamp(9px, var(--name-room) / var(--ems, 3), var(--name-most))',
    'features/keys/keys.css | .stkey-where | font-size: var(--city-size, var(--size-readout))',
    'features/keys/keys.css | .well.stkey-song | font: 400 var(--song-size, var(--size-readout)) / 1 var(--font-label)',
  ],
  'The A A of the size key shows the two sizes': [
    'features/keys/size.css | .size-letters | font: 400 var(--size-key-small) / 19px var(--font-name)',
  ],
  'The letters of the states: context on the map, not words to be read': [
    'features/map/land.css | .land-letters | font: 400 8.5px / 1 var(--font-label)',
  ],
  'The screensaver grows with the window': [
    'features/screensaver/screensaver.css | .saver-clock time | font: 400 min(30px, 9.2cqw) / 1 var(--font-name)',
    'features/screensaver/screensaver.css | .saver-stage .you-city | font-size: max(var(--size-readout), 1.9cqw)',
    'features/screensaver/screensaver.css | .saver-count | font: 400 max(var(--size-readout), 2.3cqw) / calc(var(--saver-high) - 4px) var(--font-label)',
    'features/screensaver/screensaver.css | .saver-words .saver-title | font: 400 clamp(32px, 6.4cqh, 54px) / 1 var(--font-name)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="long"] | font-size: clamp(28px, 5cqh, 42px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="longer"] | font-size: clamp(24px, 4cqh, 32px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="longest"] | font-size: clamp(22px, 3.2cqh, 27px)',
    'features/screensaver/screensaver.css | .saver-words .saver-hand, .saver-words .saver-hint | font-size: 38px',
    'features/screensaver/screensaver.css | .saver-words .saver-hand, .saver-words .saver-hint | line-height: 1.05',
    'features/screensaver/screensaver.css | .saver-words .saver-hand | font-family: var(--font-hand)',
    'features/screensaver/screensaver.css | .saver-words .saver-hint | font-family: var(--font-label)',
    'features/screensaver/screensaver.css | .saver-words .saver-hand, .saver-words .saver-hint | font-size: 30px',
    'features/screensaver/screensaver.css | .saver-clock time | font-size: clamp(30px, 5.2cqw, 112px)',
    'features/screensaver/screensaver.css | .saver-clock span | font-size: max(var(--size-readout), min(1.6cqw, 32px))',
    'features/screensaver/screensaver.css | .saver-words .saver-title | font-size: clamp(32px, min(5.1cqw, 9cqh), 112px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="long"] | font-size: clamp(28px, min(3.9cqw, 7cqh), 86px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="longer"] | font-size: clamp(24px, min(3cqw, 5.4cqh), 64px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title[data-size="longest"] | font-size: clamp(22px, min(2.6cqw, 4.6cqh), 54px)',
    'features/screensaver/screensaver.css | .saver-words .saver-hand, .saver-words .saver-hint | font-size: clamp(30px, 3.9cqw, 80px)',
    'features/screensaver/screensaver.css | .saver-lines > p | font-size: max(var(--size-readout), min(1.6cqw, 30px))',
    'features/screensaver/screensaver.css | .saver-lines .saver-who | font-size: clamp(24px, 2.4cqw, 44px)',
    'features/screensaver/screensaver.css | .saver-ticker | font-size: clamp(18px, 1.9cqw, 34px)',
    'features/screensaver/screensaver.css | .saver-also | font-size: max(var(--size-readout), min(1.4cqw, 24px))',
    'features/screensaver/screensaver.css | .saver-clock time | font-size: 40px',
    'features/screensaver/screensaver.css | .saver-clock time | font-size: 28px',
    'features/screensaver/screensaver.css | .saver-words .saver-title, .saver-words .saver-title[data-size="long"] | font-size: clamp(22px, 8cqh, 40px)',
    'features/screensaver/screensaver.css | .saver-words .saver-title:is([data-size="longer"], [data-size="longest"]) | font-size: clamp(20px, 6cqh, 30px)',
    'features/screensaver/screensaver.css | .saver-words .saver-hand, .saver-words .saver-hint | font-size: 24px',
  ],
  'A line as high as the box it centres a number or a picture in': [
    'features/keys/keys.css | .stkey-count | line-height: 18px',
    'features/keys/keys.css | .keys-tray[data-size="big"] .stkey-count | line-height: 28px',
    'features/map/map.css | .map-chip-tag | line-height: 12px',
    'features/map/map.css | .map-count | line-height: 12px',
    'features/more/more.css | .sounds-note | line-height: 19px',
  ],
  'The paper slip is ruled: a line of writing is as high as a rule': [
    'features/last10/last10.css | .slip-head | line-height: 22px',
    'features/last10/last10.css | .slip-line | line-height: 20px',
  ],
  'The welcome letter is on ruled paper too': [
    'features/welcome/welcome.css | .welcome-words h2, .welcome-words p | line-height: var(--rule)',
    'features/welcome/welcome.css | .welcome-paper .welcome-words h2 | line-height: var(--rule)',
  ],
  'A name in the pen inside a line of display letters, which must not make it taller': [
    'features/guide/guide.css | .guide-who | line-height: 0.8',
  ],
  'The plain card on an old TV (#482): sized by the window, to be read from the sofa': [
    'features/screensaver/plain.css | .plain-logo | font: 400 11vmin / 1 var(--font-name)',
    'features/screensaver/plain.css | .plain-station | font: 400 6vmin / 1.2 var(--font-name)',
    'features/screensaver/plain.css | .plain-city | font: 400 4.4vmin / 1 var(--font-label)',
    'features/screensaver/plain.css | .plain-title | font: 400 11vmin / 1.15 var(--font-name)',
    'features/screensaver/plain.css | .plain-title[data-size="long"] | font-size: 9vmin',
    'features/screensaver/plain.css | .plain-title[data-size="longer"] | font-size: 7.5vmin',
    'features/screensaver/plain.css | .plain-title[data-size="longest"] | font-size: 6.4vmin',
    'features/screensaver/plain.css | .plain-artist | font: 700 8vmin / 1.1 var(--font-hand)',
    'features/screensaver/plain.css | .plain-hint | font: 400 5.4vmin / 1.1 var(--font-label)',
    'features/screensaver/plain.css | .plain-bare | font: 400 9vmin / 1.2 var(--font-name)',
  ],
  'A TV before the fonts have come (#334), in its own letters': [
    'tv/tv.css | .tv-loading | font-size: 6vh',
    'tv/tv.css | .tv-loading | font-family: system-ui, sans-serif',
  ],
  [ZOOMED]: [
    'shell/shell.css | .shell-header .key | font-size: 11px',
    'features/bottom-keys/bottom-keys.css | .bottom-keys > .key | font-size: min(var(--size-key-small), 5.4vw / var(--up))',
    'features/bottom-keys/bottom-keys.css | .bottom-keys:has(> :nth-child(5)) > .key | font-size: min(var(--size-key-small), 4.2vw / var(--up))',
    'features/player/player.css | .player-joke | font-size: 14px',
    'features/strip/strip.css | .panel.strip[data-saver] :is(.strip-idle, .strip-quiet) | font-size: 15px',
    'features/strip/strip.css | .panel.strip[data-saver] :is(.strip-idle, .strip-quiet) | font-size: 14px',
    'features/strip/strip.css | .strip-key > span | font-size: 11px',
    'features/strip/strip.css | .strip-key > span | font-size: 10px',
    'features/screensaver/screensaver.css | .saver-words :is(.saver-title[data-size], .saver-hand, .saver-hint) | font-size: 24px',
    'features/screensaver/screensaver.css | .saver-lines > p, .saver-lines .saver-who | font-size: 14px',
  ],
  'The music note, in the device font': [
    'features/screensaver/screensaver.css | .saver-note | font: 700 20px / 1 system-ui',
  ],
};

/** Every rule that may write in the pen: a person's name, or a line of a written list of songs. */
const PEN: string[] = [
  'features/guide/guide.css | .guide-who, .guide-with',
  'features/last10/last10.css | .last10-about .last10-about-line',
  'features/last10/last10.css | .last10-about-foot > *',
  'features/stations/stations.css | .stations-foot > *',
  'features/last10/last10.css | .last10-choose',
  'features/last10/last10.css | .last10-sub',
  'features/last10/last10.css | .last10-title',
  'features/last10/last10.css | .last10-when',
  'features/last10/last10.css | .sheet-body .last10-head',
  'features/last10/last10.css | .slip',
  'features/saved/saved.css | .saved-title',
  'features/saved/saved.css | .saved-when',
  'features/saved/saved.css | .saved-who',
  'features/screensaver/plain.css | .plain-artist',
  'features/screensaver/screensaver.css | .saver-lines .saver-host',
  'features/screensaver/screensaver.css | .saver-lines .saver-who',
  'features/screensaver/screensaver.css | .saver-words .saver-hand',
  'features/strip/strip.css | .strip-artist',
  'features/welcome/welcome.css | .welcome-link',
  'features/welcome/welcome.css | .welcome-paper .welcome-words h2',
  'features/welcome/welcome.css | .welcome-words h2, .welcome-words p',
  'theme/parts.css | .paper',
  'theme/parts.css | .paper-title',
  'theme/parts.css | .sheet',
];

interface Found {
  line: string;
}

function declarations(): Found[] {
  const found: Found[] = [];
  // The benches and the page of button sounds (#190) are for builders, and fonts.css names the
  // faces themselves.
  const radio = (f: string) => !/bench\.css$|fonts\.css$|^theme\/button-sounds\//.test(f);
  for (const file of files('.css').filter(radio)) {
    for (const [, selector, body] of read(file).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      for (const [, property, value] of (body as string).matchAll(
        /(?:^|[;\s])(font(?:-size|-family)?|line-height|letter-spacing)\s*:\s*([^;]+)/g,
      )) {
        const said = (value as string).trim().replace(/\s+/g, ' ');
        if (ALLOWED[property as string]?.test(said)) continue;
        const where = (selector as string).trim().replace(/\s+/g, ' ');
        found.push({ line: `${file} | ${where} | ${property}: ${said}` });
      }
    }
  }
  return found;
}

describe('lettering', () => {
  const listed = Object.values(EXCEPTIONS).flat();
  const found = declarations().map((f) => f.line);

  it('sets no size, face, line height or letter spacing outside the named styles, but for the listed exceptions', () => {
    expect(found.filter((line) => !listed.includes(line))).toEqual([]);
  });

  it('lists no exception that is gone', () => {
    expect(listed.filter((line) => !found.includes(line))).toEqual([]);
  });

  it('sets no lettering from a script', () => {
    const scripts = [...files('.tsx'), ...files('.ts')].filter((f) => !/bench|\.test\./.test(f));
    const inline = scripts.filter((f) => /\bfont(Size|Family)?\s*:\s*['"`0-9]/.test(read(f)));
    expect(inline).toEqual([]);
  });

  const tokens = read('theme/tokens.css');
  const value = (name: string) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1];

  it('has every style on the bench, and no other', () => {
    const named = [...tokens.matchAll(/--type-([a-z-]+):/g)].map((m) => m[1]);
    expect(named.sort()).toEqual(TEXT_STYLES.map(([style]) => style).sort());
  });

  it('keeps display letters at 17 px or more, and everything at 13', () => {
    for (const [style, size, face] of TEXT_STYLES) {
      expect(value(`type-${style}`), style).toContain(`var(--size-${size})`);
      expect(value(`type-${style}`), style).toContain(`var(--font-${face})`);
      expect(parseInt(value(`size-${size}`) ?? '', 10), style).toBeGreaterThanOrEqual(
        face === 'label' ? 17 : 13,
      );
    }
  });

  // A size that grows with the window has a least size too, and that is what a phone gets.
  it('lets no exception in display letters go under 17 px', () => {
    // the rules listed above that are set in display letters, by the class that is only theirs
    const display = /\.(saver-(clock span|count|hint|lines > p|ticker|also)|stkey-(where|song))/;
    // (On a page zoomed to 150% and more the browser draws 14 px as 21 and more.)
    const small = listed
      .filter((line) => !EXCEPTIONS[ZOOMED]?.includes(line))
      .filter((line) => display.test(line) && /\| font(-size)?: /.test(line))
      .filter((line) => {
        const said = line.slice(line.lastIndexOf(': ') + 2);
        const least = said.match(/(?:clamp\()?([\d.]+)px/)?.[1];
        return !said.includes('var(--size-readout)') && Number(least) < 17;
      });
    expect(small).toEqual([]);
  });

  // Miles, 24 Dec 2026 (#242): handwriting is only for people's names and the Last 10 (and Saved
  // songs, the same kind of written list). Never for a notice, a hint or a story. 25 Dec 2026 (#321): he
  // picked a drawing with a station's line to choose by, and the links under its story, in the pen. 30 Dec 2026
  // (#571): and the welcome, which is a letter.
  it('keeps the pen to names and the written lists', () => {
    const pen = files('.css')
      .filter((f) => !/bench\.css$|fonts\.css$|tokens\.css$/.test(f))
      .flatMap((file) =>
        [...read(file).matchAll(/([^{};]+)\{([^{}]*)\}/g)]
          .filter(([, , body]) => /var\(--(type-paper-|type-person|font-hand)/.test(body as string))
          .map(([, selector]) => `${file} | ${(selector as string).trim().replace(/\s+/g, ' ')}`),
      );
    expect(pen.sort()).toEqual([...PEN].sort());
  });
});
