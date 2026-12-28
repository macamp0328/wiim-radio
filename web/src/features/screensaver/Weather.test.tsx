import { readFileSync } from 'node:fs';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import Screensaver from './index';
import { placeOf } from './Weather';

const show = (set: 'house' | 'stopped' = 'house', still = false) => {
  const { store } = createSampleStore({ set });
  render(
    <OnAirProvider store={store}>
      <Screensaver preview still={still} />
    </OnAirProvider>,
  );
  return [...document.querySelectorAll<HTMLElement>('.saver-weather > i')];
};

/** A round of this film is over, on this element. (With no AnimationEvent in jsdom, React listens for the old name.) */
const round = (el: Element, animationName: string) => {
  const event = Object.assign(new Event('webkitAnimationIteration', { bubbles: true }), {
    animationName,
  });
  fireEvent(el, event);
};

describe('the weather', () => {
  it('is two or three at a time: one that has gone by falls somewhere else next, not when it has swung', () => {
    const bits = show();
    expect(bits).toHaveLength(3);
    const [first] = bits as [HTMLElement];
    const place = () => first.style.getPropertyValue('--bit-x');
    const before = place();
    round(first.querySelector('b') as Element, 'saver-swing');
    expect(place()).toBe(before);
    round(first, 'saver-fall');
    const next = place();
    expect(next).not.toBe(before);
    round(first, 'saver-fall');
    expect([before, next]).not.toContain(place());
  });

  it('never falls twice running near the same place, nor in the same one all evening', () => {
    const places = Array.from({ length: 300 }, (_, n) => placeOf(n));
    expect(new Set(places).size).toBe(places.length);
    for (const [n, x] of places.slice(1).entries())
      expect(Math.abs(x - (places[n] as number))).toBeGreaterThan(0.3);
  });

  it.each([
    ['goes by while a station plays', 'house', false, 3],
    ['is not there when nothing does', 'stopped', false, 0],
    ['is not there when nothing may move', 'house', true, 0],
  ] as const)('%s', (_, set, still, there) => {
    expect(show(set, still)).toHaveLength(there);
  });

  it("falls by its own height: by the container's, Chrome kept the first answer, which was none", () => {
    const css = readFileSync('src/features/screensaver/screensaver.css', 'utf8');
    const fall = css.match(/@keyframes saver-fall \{[\s\S]*?\n\}/)?.[0];
    expect(fall).toContain('105%');
    expect(fall).not.toMatch(/cq/);
    // and its sizes are the window's, not those of the map it is laid behind
    const bit = css.match(/\n\.saver-weather > i \{[\s\S]*?\n\}/)?.[0];
    expect(bit).toContain('height: 100%');
    expect(bit).toContain('vmin');
    expect(bit).not.toMatch(/\dcq/);
    expect(css.match(/@keyframes saver-swing \{[\s\S]*?\n\}/)?.[0]).not.toMatch(/cq/);
  });
});
