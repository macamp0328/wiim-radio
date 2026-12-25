import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import Screensaver from './index';
import { BITS } from './Weather';

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

describe('the weather', () => {
  it('does not come round again: every bit has a time of its own', () => {
    const falls = BITS.map((bit) => bit.fall);
    expect(new Set(falls).size).toBe(falls.length);
    const middle = BITS.filter((bit) => bit.sheet === 1).map((bit) => bit.fall);
    const years = middle.reduce((all, one) => (all * one) / gcd(all, one), 1) / 31_557_600;
    expect(years).toBeGreaterThan(100);
  });

  it.each([
    ['goes by while a station plays', 'house', false, true],
    ['is not there when nothing does', 'stopped', false, false],
    ['is not there when nothing may move', 'house', true, false],
  ] as const)('%s', (_, set, still, there) => {
    const { store } = createSampleStore({ set });
    render(
      <OnAirProvider store={store}>
        <Screensaver preview still={still} />
      </OnAirProvider>,
    );
    expect(document.querySelectorAll('.saver-weather i')).toHaveLength(there ? BITS.length : 0);
  });

  it("falls by its own height: by the container's, Chrome kept the first answer, which was none", () => {
    const css = readFileSync('src/features/screensaver/screensaver.css', 'utf8');
    const fall = css.match(/@keyframes saver-fall \{[\s\S]*?\n\}/)?.[0];
    expect(fall).toContain('105%');
    expect(fall).not.toMatch(/cq/);
    // and its sizes are the window's, not those of the map it is laid behind
    const sheets = css
      .match(/\n\.saver-sheet \{[\s\S]*?@keyframes/)?.[0]
      .split('/* ---- the words')[0];
    expect(sheets).toContain('vmin');
    expect(sheets).not.toMatch(/\dcq/);
    expect(css.match(/@keyframes saver-wind \{[\s\S]*?\n\}/)?.[0]).not.toMatch(/cq/);
    expect(css.match(/\n\.saver-sheet > i \{[\s\S]*?\n\}/)?.[0]).toContain('height: 100%');
  });
});
