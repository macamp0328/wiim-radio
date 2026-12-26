import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** The pulse plays all day: one that moves a shadow has the browser draw the glow again on every frame. */
it('pulses with nothing that has to be drawn again', () => {
  const css = readFileSync('src/features/light/light.css', 'utf8');
  const pulses = css.split('@keyframes ').filter((rule) => /^light-(?!flicker)/.test(rule));
  expect(pulses).toHaveLength(10); // five, each with its glow
  for (const rule of pulses) {
    const keyframes = rule.slice(rule.indexOf('{'), rule.indexOf('\n}'));
    const moved = [...keyframes.matchAll(/^\s+([a-z-]+):/gm)].map(([, name]) => name);
    expect(
      moved.filter((name) => name !== 'opacity' && name !== 'filter'),
      rule.slice(0, 24),
    ).toEqual([]);
  }
});
