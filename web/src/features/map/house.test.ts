// A listener in the crowded north-east: no station's line strikes through the house or its words, on
// the letter map (#289) and on the screensaver (#195), where New York also stays out of New England.
import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { inOutline, MAP_WIDTH, type Point, project } from './geo';
import { unitFor } from './measure';
import {
  chipSizes,
  chipsCollide,
  faceSizes,
  KEY_ROOM,
  type Layout,
  layOut,
  type Rect,
  type Site,
  stringsOnWords,
  WORDS_HALF,
  wordsRect,
} from './spread';

const sites: Site[] = sampleSet('house').now.stations.flatMap((s) =>
  s.look ? [{ id: s.name, lat: s.look.lat, lon: s.look.lon }] : [],
);
const NEW_YORK = ['WFMU 91.1', 'WKCR 89.9'];
const PLACES = {
  'New York': { lat: 40.71, lon: -74.0 },
  Newark: { lat: 40.73, lon: -74.17 },
  Philadelphia: { lat: 39.95, lon: -75.17 },
  Boston: { lat: 42.36, lon: -71.06 },
  Washington: { lat: 38.9, lon: -77.04 },
  Durham: { lat: 35.99, lon: -78.9 },
};
/** The map units in a CSS pixel on screens 1440, 427 and 390 wide, as measured. */
// 320 wide (1.54) has no clear room for all of it: see the pull request.
const UNITS = [0.39, 0.99, 1.32];

/** East of New York and north of it, on land. */
function inNewEngland(p: Point): boolean {
  const corner = project(41, -73.5);
  return p.x > corner.x && p.y < corner.y && inOutline(p);
}

/** Does a face of this size, its middle there, stand on New England? */
const stands = (at: Point, half: number) =>
  [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].filter(([x, y]) =>
    inNewEngland({ x: at.x + (x as number) * half * 0.6, y: at.y + (y as number) * half * 0.6 }),
  ).length >= 2;

/** Is any part of the line from a to b inside the box? */
function strikes(a: Point, b: Point, r: Rect): boolean {
  for (let i = 0; i <= 200; i++) {
    const x = a.x + ((b.x - a.x) * i) / 200;
    const y = a.y + ((b.y - a.y) * i) / 200;
    if (x > r.left && x < r.right && y > r.top && y < r.bottom) return true;
  }
  return false;
}

function faults({ spots, house, top, height }: Layout, half: number): string[] {
  if (!house) return ['no house'];
  const words = wordsRect(house, WORDS_HALF);
  const body = { left: house.x - 10, top: house.y - 9, right: house.x + 10, bottom: house.y + 11 };
  const out: string[] = [];
  if (words.left < 0 || words.right > MAP_WIDTH || words.top < top || words.bottom > height) {
    out.push('words off the screen');
  }
  for (const [id, spot] of spots) {
    if (half && NEW_YORK.includes(id) && stands(spot.chip, half)) out.push(`${id} on New England`);
    if (strikes(spot.pin, spot.chip, words)) out.push(`${id}'s line through the words`);
    if (strikes(spot.pin, spot.chip, body)) out.push(`${id}'s line through the house`);
  }
  return out;
}

describe('the north-east on the screensaver', () => {
  it.each(UNITS)('marks no place for a listener off the map, at %s', (unit) => {
    const london = layOut(sites, { lat: 51.5, lon: -0.12 }, faceSizes(unit));
    expect(london.house?.off).toBe(true);
    expect(london.house?.from).toBeUndefined();
  });

  for (const [city, place] of Object.entries(PLACES)) {
    it.each(UNITS)(`is clear for a listener in ${city} at %s`, (unit) => {
      const sizes = faceSizes(unit);
      expect(faults(layOut(sites, place, sizes), sizes.half)).toEqual([]);
    });
  }
});

describe('the north-east on the letter map', () => {
  // The map drawn 884 (a wide window), 390, 346, 321 and 260 px wide: the last is a 320 px phone.
  for (const [city, place] of Object.entries(PLACES)) {
    it.each([0.39, 0.88, 0.99, 1.07, 1.32])(`is clear for a listener in ${city} at %s`, (unit) => {
      const sizes = chipSizes(unit);
      const picture = layOut(sites, place, sizes);
      const { spots, house, top, height } = picture;
      expect(faults(picture, 0)).toEqual([]);
      const keyTop = top + height - KEY_ROOM.height * unit;
      const half = sizes.across / 2;
      if (!house) throw new Error('a house');
      const words = wordsRect(house, WORDS_HALF);
      expect(words.left >= KEY_ROOM.width * unit || words.bottom <= keyTop).toBe(true);
      const chips = [...spots.values()].map((s) => s.chip);
      for (const [i, chip] of chips.entries()) {
        expect(chip.x - half >= KEY_ROOM.width * unit || chip.y + half <= keyTop).toBe(true);
        for (const other of chips.slice(i + 1)) {
          expect(chipsCollide(chip, other, sizes)).toBe(false);
        }
      }
    });
  }
});

describe('the strings and the words by the house', () => {
  const places = {
    ...PLACES,
    Austin: { lat: 30.3, lon: -97.7 },
    // far off, on the island
    London: { lat: 51.5, lon: -0.12 },
  };
  // The map on phones 320 to 427 px wide.
  for (const [city, place] of Object.entries(places)) {
    it.each([320, 360, 390, 427])(
      `leaves them clear for a listener in ${city} at %i px`,
      (screen) => {
        const { spots, house } = layOut(sites, place, chipSizes(unitFor(screen - 62)));
        if (!house) throw new Error('a house');
        const pins = [...spots.values()].map((s) => s.pin);
        expect(stringsOnWords(house, pins)).toBe(0);
        // and the house is still near: not moved off to another part of the country
        if (house.from) {
          expect(Math.hypot(house.x - house.from.x, house.y - house.from.y)).toBeLessThan(45);
        }
      },
    );
  }
});
