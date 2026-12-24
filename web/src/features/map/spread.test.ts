import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_PLACE, sampleSet } from '../../api';
import { inOutline, onTheMap, type Point, project, STAGE_HEIGHT, STAGE_SHORT } from './geo';
import {
  CHIP,
  CHIP_AREA,
  chipSizes,
  chipsCollide,
  FACE,
  faceSizes,
  fanPins,
  frameFor,
  HOUSE_AREA,
  HOUSE_CLEAR,
  KEY_CORNER,
  KEY_ROOM,
  type Layout,
  layOut,
  placeHouse,
  routePath,
  SHORT,
  type Site,
  TALL,
  WORDS_HALF,
  wordsRect,
} from './spread';

// These lay out whole maps: seconds of arithmetic with nothing to wait for. On a busy Mac the usual 5 seconds
// ran out on tests that were right.
vi.setConfig({ testTimeout: 30_000 });

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function sitesOf(set: 'house' | 'padded'): Site[] {
  return sampleSet(set).now.stations.flatMap((s) =>
    s.look ? [{ id: s.name, lat: s.look.lat, lon: s.look.lon }] : [],
  );
}

/** One station in New York and one in Jersey City. */
const NEW_YORK = ['WFMU 91.1', 'WKCR 89.9'];
/** Two stations in Chapel Hill, at the very same place, and one in Durham: a single dot at this scale. */
const TRIANGLE = ['WXYC 89.3', 'WUNC 91.5', 'WNCU 90.7'];
const trio = () => sitesOf('house').filter((s) => TRIANGLE.includes(s.id));

/** What must hold for any picture: chips apart and on the map, no dot or corner key covered. */
function expectReadable({ spots, height }: Layout) {
  const { chipArea, keyCorner } = height === STAGE_SHORT ? SHORT : TALL;
  const all = [...spots.entries()];
  for (const [id, spot] of all) {
    const { chip } = spot;
    expect(chip.x, id).toBeGreaterThanOrEqual(chipArea.left);
    expect(chip.x, id).toBeLessThanOrEqual(chipArea.right);
    expect(chip.y, id).toBeGreaterThanOrEqual(chipArea.top);
    expect(chip.y, id).toBeLessThanOrEqual(chipArea.bottom);
    expect(
      chip.x - CHIP / 2 >= keyCorner.right || chip.y + CHIP / 2 <= keyCorner.top,
      `${id} is on the Screensaver key`,
    ).toBe(true);
    for (const [other, o] of all) {
      expect(
        Math.max(Math.abs(chip.x - o.pin.x), Math.abs(chip.y - o.pin.y)),
        `${id} covers the dot of ${other}`,
      ).toBeGreaterThanOrEqual(FACE / 2 + 3);
      if (other !== id) expect(chipsCollide(chip, o.chip), `${id} on ${other}`).toBe(false);
    }
  }
}

/**
 * A dot, or a chip, is nearer its own city than it is to any other station's. With `knotsAside`,
 * the other stations of its own knot (all but the same place) are left out. Two stations in one city
 * are never told apart by this: the city is right for both. `aLittle` is how far over the middle between
 * two cities still reads as the right one: a chip has its letters and its leader line to say so.
 */
function expectNearestOwn(
  { spots }: Layout,
  what: 'pin' | 'chip',
  knotsAside = false,
  aLittle = 0,
) {
  for (const [id, spot] of spots) {
    for (const [other, o] of spots) {
      if (other === id || distance(spot.city, o.city) < 0.5) continue;
      if (knotsAside && o.knot === spot.knot) continue;
      expect(
        distance(spot[what], spot.city),
        `the ${what} of ${id} reads as ${other}`,
      ).toBeLessThan(distance(spot[what], o.city) + aLittle);
    }
  }
}

describe('spreading Chapel Hill and Durham', () => {
  it('starts from real places that all but coincide', () => {
    const at = trio().map((s) => project(s.lat, s.lon));
    expect(at).toHaveLength(3);
    for (const a of at) for (const b of at) expect(distance(a, b)).toBeLessThan(2);
  });

  it('by themselves, ends up apart, readable, each still nearest its own city', () => {
    const picture = layOut(trio(), null);
    const spots = [...picture.spots.values()];
    for (const [i, a] of spots.entries()) {
      for (const b of spots.slice(i + 1)) {
        expect(distance(a.pin, b.pin)).toBeGreaterThanOrEqual(5.5);
        expect(chipsCollide(a.chip, b.chip)).toBe(false);
      }
    }
    expectReadable(picture);
    expectNearestOwn(picture, 'pin');
    expectNearestOwn(picture, 'chip');
  });

  it.each([
    ['with no listener', null],
    ['with the sample listener', SAMPLE_PLACE],
  ])('in the whole lineup %s, no dot or chip reads as another city', (_, listener) => {
    const picture = layOut(sitesOf('house'), listener);
    expectReadable(picture);
    expectNearestOwn(picture, 'pin');
    // Cities a unit apart (New York and Jersey City, Durham and Chapel Hill) are one place to a chip.
    expectNearestOwn(picture, 'chip', true, 8);
  });

  it('moves a dot only a few units, and only in a knot', () => {
    const { spots } = layOut(sitesOf('house'), null);
    for (const [id, spot] of spots) {
      const moved = distance(spot.pin, spot.city);
      expect(moved, id).toBeLessThan(6);
      const alone = [...spots.values()].filter((o) => o.knot === spot.knot).length === 1;
      if (alone) expect(moved, id).toBe(0);
    }
  });
});

describe('spreading any lineup', () => {
  it('holds eighteen stations readable, every dot nearest its own knot', () => {
    const picture = layOut(sitesOf('padded'), SAMPLE_PLACE);
    expect(picture.spots.size).toBe(18);
    expectReadable(picture);
    expectNearestOwn(picture, 'pin', true);
    // And the crowded ones are still among their own.
    for (const name of [...NEW_YORK, ...TRIANGLE]) {
      const spot = picture.spots.get(name);
      if (!spot) throw new Error(`no ${name}`);
      expect(distance(spot.pin, spot.city), name).toBeLessThan(6);
    }
  });

  it('draws the same picture whatever order the stations come in', () => {
    const sites = sitesOf('padded');
    const sorted = (p: Layout) => [...p.spots.entries()].sort(([a], [b]) => a.localeCompare(b));
    const first = sorted(layOut(sites, SAMPLE_PLACE));
    const backwards = [...sites].reverse();
    const shuffled = [...sites.slice(7), ...sites.slice(0, 7)].sort(
      (a, b) => a.lon - b.lon || a.lat - b.lat,
    );
    expect(sorted(layOut(backwards, SAMPLE_PLACE))).toEqual(first);
    expect(sorted(layOut(shuffled, SAMPLE_PLACE))).toEqual(first);
    // About 0.2 s on a quiet Mac and nearly 1 s when busy (#164): a long limit, not the usual 5 s.
  }, 20_000);

  it('parts two stations given the very same place', () => {
    const picture = layOut(
      [
        { id: '1', lat: 40, lon: -90 },
        { id: '2', lat: 40, lon: -90 },
      ],
      null,
    );
    const [a, b] = [...picture.spots.values()];
    if (!a || !b) throw new Error('two spots');
    expect(distance(a.pin, b.pin)).toBeGreaterThanOrEqual(5.5);
    expectReadable(picture);
  });

  it('still gives every station a chip when there are too many for one corner', () => {
    const crowd = Array.from({ length: 16 }, (_, i) => ({
      id: String(i),
      lat: 40.7 + (i % 4) * 0.1,
      lon: -74 - Math.floor(i / 4) * 0.1,
    }));
    const picture = layOut(crowd, null);
    expect(picture.spots.size).toBe(16);
    expectReadable(picture);
  });

  it('shows a station that is off the drawing at its edge', () => {
    const { spots } = layOut([{ id: 'London', lat: 51.5, lon: -0.1 }], null);
    expect(spots.get('London')?.pin.x).toBe(CHIP_AREA.right);
  });
});

describe('on every size of screen', () => {
  const AUSTIN = { lat: 30.3, lon: -97.7 };
  const homes = [
    ['the sample house', SAMPLE_PLACE],
    ['Austin', AUSTIN],
    ['New York', { lat: 40.7, lon: -74 }],
    ['no place', null],
  ] as const;

  // How wide the drawing is on a 320, 360, 384 and 412 px phone, and in the side panel at 900.
  describe.each([272, 312, 336, 360, 320])('with the map %i px wide', (width) => {
    const px = width / 344;
    it.each(homes)('no chip touches another, the edge or the key, with %s', (_, home) => {
      for (const set of ['house', 'padded'] as const) {
        const { spots, top, height } = layOut(sitesOf(set), home, chipSizes(1 / px));
        const all = [...spots].map(([id, s]) => ({
          id,
          // In real pixels from the drawing's own corner.
          x: s.chip.x * px,
          y: (s.chip.y - top) * px,
        }));
        expect(all).toHaveLength(sitesOf(set).length);
        for (const [i, a] of all.entries()) {
          // On air a chip reaches 24 px from its middle; the panel has 6 px round the drawing.
          expect(Math.min(a.x, width - a.x, a.y), a.id).toBeGreaterThanOrEqual(24 - 6);
          expect(height * px - a.y, a.id).toBeGreaterThanOrEqual(24 - 6);
          // The key: 3 px in, 9 px up, 40 px high and under 102 px wide.
          expect(a.x - 20 >= 102 || a.y + 20 <= height * px - 49, `${a.id} on the key`).toBe(true);
          for (const b of all.slice(i + 1)) {
            const [dx, dy] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
            expect(dx >= 39.9 || dy >= 43.9, `${a.id} on ${b.id} (${set})`).toBe(true);
          }
        }
      }
    });
  });

  it('makes the stage taller only when the chips do not fit', () => {
    const tiny = chipSizes(344 / 272);
    expect(layOut(sitesOf('house'), AUSTIN)).toMatchObject({ top: 0, height: STAGE_SHORT });
    const crowded = layOut(sitesOf('padded'), AUSTIN, tiny);
    expect(crowded.top).toBeLessThan(0);
    expect(crowded.height).toBeGreaterThan(STAGE_SHORT);
  });

  it.each([224, 252, 332, 660])('keeps the faces apart on a %i px screensaver map', (width) => {
    const px = width / 344;
    const { spots, top } = layOut(sitesOf('house'), SAMPLE_PLACE, faceSizes(1 / px));
    const big = Math.max(32, 0.116 * width) / 2 + Math.max(4, 0.015 * width);
    const small = Math.max(20, 0.064 * width) / 2;
    // Room beside the map: the window's padding, 14 px on a phone and 16 or more on a wide window.
    const beside = width > 400 ? 16 : 14;
    const all = [...spots.values()].map((s) => ({ x: s.chip.x * px, y: (s.chip.y - top) * px }));
    for (const [i, a] of all.entries()) {
      expect(a.x, 'the left edge').toBeGreaterThanOrEqual(big - beside - 0.5);
      expect(width - a.x, 'the right edge').toBeGreaterThanOrEqual(big - beside - 0.5);
      for (const b of all.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(big + small - 1);
    }
  });

  it('holds New York close to New York on the screensaver', () => {
    const { spots } = layOut(sitesOf('house'), SAMPLE_PLACE, faceSizes(344 / 332));
    for (const name of NEW_YORK) {
      const spot = spots.get(name);
      if (!spot) throw new Error(`no ${name}`);
      const far = distance(spot.chip, spot.pin);
      // close by, or else out over the sea: never over somebody else's state (#195)
      if (far >= 45) expect(inOutline(spot.chip), name).toBe(false);
      expect(far, name).toBeLessThan(90);
    }
  });

  it('keeps the words by the house off the key when the page is zoomed in', () => {
    // 360 px at 130 percent: the drawing is 229 px wide, and the key covers much more of it.
    const unit = 344 / 224;
    const { house, top, height } = layOut(sitesOf('house'), SAMPLE_PLACE, chipSizes(unit));
    if (!house) throw new Error('a house');
    const words = wordsRect(house, WORDS_HALF);
    const keyTop = top + height - KEY_ROOM.height * unit;
    expect(words.left / unit >= 100 || words.bottom <= keyTop).toBe(true);
  });
});

describe('the house', () => {
  const pins = () => [...layOut(sitesOf('padded'), null).spots.values()].map((s) => s.pin);

  it('is not drawn when no place is known', () => {
    expect(placeHouse(null, pins())).toBeNull();
    expect(placeHouse({ lat: Number.NaN, lon: -95 }, pins())).toBeNull();
    expect(layOut(sitesOf('house'), null).house).toBeNull();
  });

  it('stands where the sketch draws it for the sample place', () => {
    const house = placeHouse(SAMPLE_PLACE, pins());
    expect(house?.off).toBe(false);
    expect(house?.x).toBeCloseTo(172, 0);
    expect(house?.y).toBeCloseTo(222, 0);
  });

  it("moves aside when the city is a station's own", () => {
    const all = pins();
    const house = placeHouse({ lat: 30.3, lon: -97.7 }, all);
    if (!house) throw new Error('a house');
    expect(house.off).toBe(false);
    for (const pin of all) expect(distance(pin, house)).toBeGreaterThanOrEqual(HOUSE_CLEAR);
    // Still close by: it reads as the same city.
    expect(distance(house, project(30.3, -97.7))).toBeLessThan(30);
  });

  it.each([
    ['east of it', 50.1, 8.7, (x: number) => x > 250],
    ['west of it', 35.7, 139.7, (x: number) => x < 100],
    ['far to the south-west', -36.8, 174.7, (x: number) => x < 172],
  ])('stands at the edge of the map for a place %s', (_, lat, lon, side) => {
    expect(onTheMap(project(lat, lon))).toBe(false);
    const house = placeHouse({ lat, lon }, pins());
    if (!house) throw new Error('a house');
    expect(house.off).toBe(true);
    expect(side(house.x)).toBe(true);
    expect(house.x).toBeGreaterThanOrEqual(HOUSE_AREA.left);
    expect(house.x).toBeLessThanOrEqual(HOUSE_AREA.right);
    expect(house.y).toBeGreaterThanOrEqual(HOUSE_AREA.top);
    expect(house.y).toBeLessThanOrEqual(HOUSE_AREA.bottom);
    // Never behind the Screensaver key.
    expect(house.x > KEY_CORNER.right || house.y < KEY_CORNER.top - 10).toBe(true);
  });

  it.each([
    SAMPLE_PLACE,
    { lat: 30.3, lon: -97.7 },
    { lat: 50.1, lon: 8.7 },
    { lat: 44, lon: -100 },
  ])('has no chip on it, at %o', (listener) => {
    const picture = layOut(sitesOf('padded'), listener);
    const { house } = picture;
    if (!house) throw new Error('a house');
    expectReadable(picture);
    for (const [id, { chip }] of picture.spots) {
      expect(
        Math.abs(chip.x - house.x) >= CHIP / 2 + 11 || Math.abs(chip.y - house.y) >= CHIP / 2 + 11,
        id,
      ).toBe(true);
    }
  });

  it('is reached by a route that starts at the dot and ends at the door', () => {
    const d = routePath({ x: 10, y: 20 }, { x: 172, y: 222 });
    expect(d.startsWith('M10 20C10 60 172 186 172 222')).toBe(true);
    // Next door: an almost straight little line, not a loop.
    expect(routePath({ x: 100, y: 100 }, { x: 100, y: 118 })).toBe(
      'M100 100C100 106 100 112.6 100 118',
    );
  });
});

describe('the height of the stage', () => {
  const AUSTIN = { lat: 30.3, lon: -97.7 };
  // The Screensaver key on a 320 px phone, and half a 40 px chip there, in map units.
  const key = { right: KEY_ROOM.width, top: STAGE_SHORT - KEY_ROOM.height };
  const HALF_CHIP_AT_320 = 26;

  /** Every half degree of latitude and longitude that falls on the drawn country. */
  const onTheCountry = () => {
    const places: { lat: number; lon: number }[] = [];
    for (let lat = 24; lat <= 50; lat += 0.5) {
      for (let lon = -126; lon <= -66; lon += 0.5) {
        if (inOutline(project(lat, lon))) places.push({ lat, lon });
      }
    }
    return places;
  };

  it.each([
    ['no place', null],
    ['a place that cannot be read', { lat: Number.NaN, lon: -95 }],
    ['the house in Austin', AUSTIN],
    ['the house in the north-west', { lat: 46, lon: -115 }],
  ])('is short with %s', (_, place) => {
    expect(frameFor(place)).toBe(SHORT);
    expect(layOut(sitesOf('house'), place).height).toBe(STAGE_SHORT);
  });

  it.each([
    ['for a house off the coast, where the sketch draws it', SAMPLE_PLACE],
    ['for a place off the map to the east', { lat: 50.1, lon: 8.7 }],
    ['for a place off the map to the north', { lat: 62, lon: -100 }],
  ])('keeps the room under the country %s', (_, place) => {
    expect(frameFor(place)).toBe(TALL);
    expect(layOut(sitesOf('house'), place).height).toBe(STAGE_HEIGHT);
  });

  // The map's widths: a 320 px phone, Miles's phone and the floor, and a wide side panel.
  it.each([272, 340, 376, 520])('keeps the whole key clear on a %i px map (#266)', (width) => {
    const unit = 344 / width;
    for (const place of [SAMPLE_PLACE, AUSTIN, { lat: 50.1, lon: 8.7 }, null]) {
      const { spots, house, top, height } = layOut(sitesOf('house'), place, chipSizes(unit));
      const right = KEY_ROOM.width * unit;
      const keyTop = top + height - KEY_ROOM.height * unit;
      if (house) {
        const words = wordsRect(house, house.off ? 24 : WORDS_HALF);
        expect(words.left >= right || words.bottom <= keyTop, 'the words').toBe(true);
      }
      for (const [id, { chip }] of spots) {
        expect(
          chip.x - (CHIP / 2) * unit >= right || chip.y + (CHIP / 2) * unit <= keyTop,
          id,
        ).toBe(true);
      }
    }
  });

  it('holds the house and its words, clear of the key, wherever on the country it is', () => {
    const pins = fanPins(sitesOf('padded'), SHORT.chipArea).map((p) => p.pin);
    const places = onTheCountry();
    expect(places.length).toBeGreaterThan(1000);
    const wrong = places.filter((place) => {
      const house = placeHouse(place, pins, frameFor(place));
      if (!house || frameFor(place) !== SHORT) return true;
      const words = wordsRect(house, WORDS_HALF);
      const houseClear = house.x - 11 >= key.right || house.y + 14 <= key.top;
      const wordsClear = words.left >= key.right || words.bottom <= key.top;
      return !houseClear || !wordsClear || words.top < 0 || words.bottom > STAGE_SHORT;
    });
    expect(wrong).toEqual([]);
  });

  it('puts the words over the house only where the key is in the way', () => {
    const atlanta = { lat: 33.7, lon: -84.4 };
    expect(layOut(sitesOf('house'), atlanta).house?.above).toBe(false);
    // Austin's words would fall on the key; off the coast the tall stage has room under the house.
    const pins = fanPins(sitesOf('house'), SHORT.chipArea).map((p) => p.pin);
    expect(placeHouse(AUSTIN, pins, SHORT)?.above).toBe(true);
    expect(layOut(sitesOf('house'), SAMPLE_PLACE).house?.above).toBe(false);
  });

  it.each([
    ['no listener', null],
    ['Austin', AUSTIN],
    ['El Paso', { lat: 31.8, lon: -106.5 }],
    ['the far south of Texas', { lat: 26.2, lon: -98.2 }],
    ['the tip of Florida', { lat: 25.2, lon: -80.6 }],
    ['Los Angeles', { lat: 34.05, lon: -118.25 }],
  ])('on a 320 px phone no chip is on the key or the words, with %s', (_, place) => {
    // As the page asks for it there: the map is 272 px wide, and everything on it takes more room.
    const unit = 344 / 272;
    const half = (CHIP / 2) * unit;
    for (const set of ['house', 'padded'] as const) {
      expectReadable(layOut(sitesOf(set), place));
      const picture = layOut(sitesOf(set), place, chipSizes(unit));
      const keyTop = picture.top + picture.height - KEY_ROOM.height * unit;
      const words = picture.house ? wordsRect(picture.house, WORDS_HALF) : null;
      for (const [id, { chip }] of picture.spots) {
        expect(
          chip.x - half >= KEY_ROOM.width * unit || chip.y + half <= keyTop,
          `${id} is on the key (${set})`,
        ).toBe(true);
        if (!words) continue;
        // By the chip's whole tap box, so no tap on the words tunes.
        expect(
          chip.x + half <= words.left ||
            chip.x - half >= words.right ||
            chip.y + half <= words.top ||
            chip.y - half >= words.bottom,
          `${id} is on the words (${set})`,
        ).toBe(true);
      }
    }
  });

  it('keeps every tap box off the words on a small phone, wherever on the country the house is', () => {
    const sites = sitesOf('house');
    const touching: string[] = [];
    // A coarse sweep: each place is a whole layout, and a slow machine does a few dozen a second.
    for (let lat = 27; lat <= 47; lat += 5) {
      for (let lon = -119; lon <= -74; lon += 7.5) {
        const { spots, house } = layOut(sites, { lat, lon });
        if (!house || house.off) continue;
        const words = wordsRect(house, WORDS_HALF);
        for (const [id, { chip }] of spots) {
          const clear =
            chip.x + HALF_CHIP_AT_320 <= words.left ||
            chip.x - HALF_CHIP_AT_320 >= words.right ||
            chip.y + HALF_CHIP_AT_320 <= words.top ||
            chip.y - HALF_CHIP_AT_320 >= words.bottom;
          if (!clear) touching.push(`${id} at ${lat}, ${lon}`);
        }
      }
    }
    expect(touching).toEqual([]);
  }, 20_000);
});
