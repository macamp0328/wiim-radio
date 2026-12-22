// The strip's lines that clip (overflow: hidden, one line, an ellipsis) must have room for the
// tails of g, y and p and for commas. This reads the stylesheet, not the page: a browser measures
// it for real (scrollHeight against clientHeight), which is how the cut-off foot line was found in
// the built page, and no unit test here can lay text out. What this guards is the cause: a line
// box no taller than the type, and a flex item allowed to shrink below its own text.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'strip.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

function block(selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(start, css.indexOf('}', start));
}

/** Type size and line height in px of a rule, from `font: 400 17px / 20px ...` or the longhands. */
function lines(selector: string): { size: number; line: number } {
  const rule = block(selector);
  const shorthand = /font:\s*[\d.]+\s+([\d.]+)px\s*\/\s*([\d.]+)(px)?/.exec(rule);
  if (shorthand) {
    const size = Number(shorthand[1]);
    return { size, line: shorthand[3] ? Number(shorthand[2]) : size * Number(shorthand[2]) };
  }
  const size = Number(/font-size:\s*([\d.]+)px/.exec(rule)?.[1]);
  const lh = /line-height:\s*([\d.]+)(px)?/.exec(rule);
  return { size, line: lh ? (lh[2] ? Number(lh[1]) : size * Number(lh[1])) : size };
}

describe('the strip leaves room for descenders', () => {
  for (const selector of ['.strip-name', '.strip-song', '.strip-foot']) {
    it(`${selector} has a line taller than its type`, () => {
      const { size, line } = lines(selector);
      expect(size).toBeGreaterThan(0);
      expect(line / size).toBeGreaterThanOrEqual(1.1);
    });
  }

  it('the foot line is not squeezed by the rows above it', () => {
    expect(block('.strip-foot')).toMatch(/flex:\s*none/);
  });
});
