import { describe, expect, it } from 'vitest';
import { ALL, type Box, draw, FLY, HOLD, homeward, OUT, picture, reel, shapeOf } from './film';

const sheet: Box = { left: 14, top: 66, width: 399, height: 640 };
const key: Box = { left: 150, top: 300, width: 120, height: 120 };
/** Keys in every corner: over the header, at a side, right down at the tray's foot. */
const shapes = [
  shapeOf(key, 300, 427, HOLD, sheet),
  shapeOf({ ...key, left: 10, top: 90 }, 90, 427, HOLD, sheet),
  shapeOf({ ...key, left: 290, top: 560 }, 560, 427, HOLD, sheet),
  shapeOf({ ...key, top: 14 }, 14, 897, HOLD, { left: 188, top: 66, width: 520, height: 196 }),
];

describe('the film of the paper', () => {
  it.each(shapes)('goes on from picture to picture, with no jump anywhere (%#)', (shape) => {
    let was = picture(shape, -HOLD);
    for (let v = -HOLD + 1; v <= ALL; v++) {
      const now = picture(shape, v);
      // the slip becomes the sheet when all of it is on the roll, so nobody sees that
      if (now.is !== was.is)
        expect([was.shows, now.shows].map((n) => Math.round(n))).toEqual([0, 0]);
      expect(Math.abs(now.x - was.x)).toBeLessThan(4);
      expect(Math.abs(now.y - was.y)).toBeLessThan(6);
      expect(Math.abs(now.shows - was.shows)).toBeLessThan(6);
      expect(Math.abs(now.tilt - was.tilt)).toBeLessThan(0.2);
      expect(Math.abs(now.dim - was.dim)).toBeLessThan(0.01);
      expect(Math.abs(now.shadow - was.shadow)).toBeLessThan(0.5);
      if (now.roll.thick && was.roll.thick)
        expect(Math.abs(now.roll.width - was.roll.width)).toBeLessThan(8);
      was = now;
    }
  });

  it('starts inside the key and ends as the sheet, with nothing of the roll left', () => {
    const [shape] = shapes as [(typeof shapes)[number]];
    expect(picture(shape, -HOLD).shows).toBe(0);
    const end = picture(shape, ALL);
    expect(end).toMatchObject({ is: 'sheet', shows: 640, y: 66, tilt: 0, dim: 1 });
    expect(end.roll.thick).toBeCloseTo(0);
    expect(draw(shape, ALL).sheet.transform).toBe('translate(0px, 0px)');
    expect(draw(shape, ALL).sheetWindow.transform).toBe('translate(0px, 0px)');
  });

  it('keeps the slip on the page over a key of the top row', () => {
    for (const shape of shapes) {
      for (let v = -HOLD; v <= OUT; v += 10) expect(picture(shape, v).y).toBeGreaterThan(-12);
    }
  });

  it('only ever changes transform and opacity', () => {
    for (const to of [sheet, null]) {
      const { parts } = reel({ ...(shapes[0] as (typeof shapes)[number]), to });
      const used = Object.values(parts).flatMap((film) => film.flatMap((one) => Object.keys(one)));
      expect(used.filter((name) => name !== 'transform' && name !== 'opacity')).toEqual([]);
    }
  });

  it('is a small film while the finger may still be tapping', () => {
    const { length, parts } = reel(shapeOf(key, 300, 427, HOLD, null));
    expect(length).toBe(HOLD + OUT);
    expect(Object.keys(parts)).toEqual(['window', 'slip']);
  });

  it('is in the air at the same place on the way home', () => {
    const [shape] = shapes as [(typeof shapes)[number]];
    for (const v of [0, OUT, OUT + FLY / 2, ALL])
      expect(picture(homeward(shape), v)).toEqual(picture(shape, v));
  });
});
