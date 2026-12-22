import { describe, expect, it } from 'vitest';
import { readCss } from '../theme/readCss';

// jsdom has no layout, so it cannot measure a page. These guard the rules that make the page
// unable to grow sideways; `npm run check:overflow` (scripts/overflow-check.mjs) measures it in
// Chrome at 390 px on every route.
const css = readCss();
const shell = css['shell/shell.css'] ?? '';
const rule = (selector: string) => {
  const m = shell.match(
    new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`),
  );
  return m?.[1] ?? '';
};

describe('the page cannot be widened by a slot', () => {
  it('cuts what does not fit at the frame, instead of letting it push the page sideways', () => {
    expect(rule('.shell')).toMatch(/overflow-x:\s*clip/);
    expect(rule('.shell')).toMatch(/min-width:\s*0/);
    expect(css['bench/bench.css']).toMatch(/\.bench \{[^}]*overflow-x:\s*clip/);
  });

  it('lets every box on the way down shrink', () => {
    for (const selector of ['.shell-header', '.shell-slot']) {
      expect(rule(selector), selector).toMatch(/min-width:\s*0/);
    }
    expect(shell).toMatch(/\.shell-deck-col,\s*\.shell-deck \{[^}]*min-width:\s*0/);
  });

  it('gives the header slots room to shrink, not a fixed width', () => {
    expect(rule('.shell-light')).toMatch(/flex:\s*0 1 134px/);
    expect(rule('.shell-switch')).toMatch(/flex:\s*0 1 auto/);
    expect(rule('.shell-light')).not.toMatch(/(?<!max-)min-width:\s*\d/);
  });

  it('keeps a stub inside its slot, cutting its words', () => {
    const parts = css['theme/parts.css'] ?? '';
    expect(parts).toMatch(/\.stub \{[^}]*min-width:\s*0[^}]*overflow:\s*hidden/s);
  });
});

describe('what the wide layout leaves out', () => {
  it('drops the Guide key, which the Map or Guide switch stands in for', () => {
    expect(rule('.shell[data-wide="true"] .bk-guide')).toMatch(/display:\s*none/);
  });
});
