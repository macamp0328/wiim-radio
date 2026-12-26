// An animation that a scroll plays has no time of its own, so a browser that does not know
// `animation-timeline` plays it by the clock: over at once, and left at its last picture. For the
// keys on their side that was every key turned away and dim. So each stands in an `@supports`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const ASKS = '@supports (animation-timeline: view())';

/** The text without the blocks that only a browser with scroll animations reads. */
function withoutAsked(css: string): string {
  const from = css.indexOf(ASKS);
  if (from < 0) return css;
  let deep = 0;
  let to = css.indexOf('{', from);
  do {
    if (css[to] === '{') deep++;
    if (css[to] === '}') deep--;
    to++;
  } while (deep > 0 && to < css.length);
  return css.slice(0, from) + withoutAsked(css.slice(to));
}

it('asks whether a scroll can play an animation before giving it one', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('.css'),
  );
  const text = (f: string) => readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(files.some((f) => text(f).includes('animation-timeline:'))).toBe(true);
  expect(files.filter((f) => withoutAsked(text(f)).includes('animation-timeline'))).toEqual([]);
});
