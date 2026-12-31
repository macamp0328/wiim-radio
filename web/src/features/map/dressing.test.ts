// Miles picked face and letters so that a station can be chosen by reading (#365): no name may be
// covered, by a neighbour's face, hat or number, at any width, with all 18 stations.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { stationMark } from '../../theme';
import { type Atlas, keyRoom, layAtlas, type Site } from './atlas';
import type { Box } from './counts';
import { type Chip, dress, eyesBox, numberWide, tagBox } from './dressing';
import { wideFor } from './measure';

const set = sampleSet('house');
const HOME = set.now.listener ?? null;
// A station goes by its slot number, as on the page: `layAtlas` breaks ties by it, and two stations
// stand in one place (WXYC and WUNC). The Drop joined after the sample was recorded (24 Dec 2026):
// its slot and place as onair/stations.py has them.
const LINEUP = [
  ...set.now.stations.flatMap((s) =>
    s.look
      ? [{ id: String(s.slot), name: s.name, lat: s.look.lat as number, lon: s.look.lon as number }]
      : [],
  ),
  { id: '18', name: 'The Drop 104.7', lat: 39.74, lon: -104.99 },
];
const SITES: Site[] = LINEUP.map(({ id, lat, lon }) => ({ id, lat, lon }));

const clash = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Where the faces go hangs on the width alone: not on what plays, nor on the numbers. It is by far
// the slow part (#444), so each width is laid out once, as the page lays it out once.
const maps = new Map<number, Atlas>();
function mapFor(wide: number): Atlas {
  const atlas = maps.get(wide) ?? layAtlas(SITES, HOME, wide);
  maps.set(wide, atlas);
  return atlas;
}

/** Everything that lies over a name, a number or a neighbour's eyes, for one picture. */
function covered(wide: number, onAir: string, count: number | null): string[] {
  const { pins, height } = mapFor(wideFor(wide));
  const px = wide / wideFor(wide);
  const keys = keyRoom(wideFor(wide));
  // In the stations' own order, as the page hands them over: `dress` places one after another.
  const chips: (Chip & { name: string })[] = LINEUP.flatMap(({ id, name }) => {
    const chip = pins.get(id)?.chip;
    if (!chip) return [];
    const at = { x: chip.x * px, y: chip.y * px };
    return [{ id, name, ...at, big: id === onAir, mark: stationMark(name), count }];
  });
  const dressed = dress(chips, { left: -3, top: -3, right: wide + 3, bottom: height * px + 3 }, [
    { left: 0, top: height * px - keys.height, right: keys.width, bottom: height * px },
  ]);
  const words = chips.flatMap((c) => {
    const d = dressed.get(c.id);
    const tag = { of: c.name, what: 'name', box: tagBox(c, d?.shift ?? 0) };
    if (!d?.number) return [tag];
    const { x, y } = d.number;
    const left = c.x + x;
    const box = { left, top: c.y + y, right: left + numberWide(count ?? 0), bottom: c.y + y + 15 };
    return [tag, { of: c.name, what: 'number', box }];
  });
  const bad: string[] = [];
  // The keys lie over everything in their corner.
  const key = {
    left: 3,
    top: height * px - keys.height,
    right: keys.width,
    bottom: height * px - 9,
  };
  for (const a of words) if (clash(a.box, key)) bad.push(`${a.of}'s ${a.what} under the key`);
  words.forEach((a, i) => {
    for (const b of words.slice(i + 1)) {
      if (clash(a.box, b.box)) bad.push(`${a.of}'s ${a.what} on ${b.of}'s ${b.what}`);
    }
    for (const c of chips) {
      if (c.name !== a.of && clash(a.box, eyesBox(c))) bad.push(`${a.of}'s ${a.what} on ${c.name}`);
    }
  });
  return bad;
}

// The drawing's own width on screens 320, 390 and 427 wide, in the column of a phone on its side
// (568 and 897) and of a laptop (1180 and 1440).
const WIDTHS = [260, 274, 295, 322, 335, 365, 310, 388];

describe('no name is covered (#365)', () => {
  it('is over the real lineup', () => {
    expect(SITES).toHaveLength(18);
  });

  it.each(WIDTHS)('with the drawing %i px wide, whichever station is on air', (wide) => {
    const all = LINEUP.flatMap(({ id, name }) =>
      covered(wide, id, null).map((bad) => `${name} on: ${bad}`),
    );
    expect(all).toEqual([]);
  });

  it.each(WIDTHS)('with a number by every station, %i px wide', (wide) => {
    // All 18 with a three-figure number is more than a small map holds clear of every eye, so
    // there only the words are held: no name and no number under another.
    const words = /('s name|'s number on .*'s number|under the key)/;
    const all = SITES.flatMap(({ id }) => [
      ...covered(wide, id, 3),
      ...covered(wide, id, 128).filter((bad) => words.test(bad)),
    ]);
    expect(all).toEqual([]);
  });

  it('draws every face and hat under every name and number', () => {
    const css = readFileSync('src/features/map/map.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, at, body]) => ({
      at: (at ?? '').trim(),
      z: Number(/z-index:\s*(\d+)/.exec(body ?? '')?.[1] ?? Number.NaN),
    }));
    const layers = (part: RegExp) =>
      rules.filter((r) => part.test(r.at) && !Number.isNaN(r.z)).map((r) => r.z);
    // A chip with a layer of its own would keep its name under the next chip's face.
    expect(layers(/\.map-chip(\[[^\]]*\])?(,|$)/)).toEqual([]);
    const faces = layers(/\.map-chip-face/);
    const words = [...layers(/\.map-chip-tag/), ...layers(/\.map-count/)];
    expect(faces.length).toBeGreaterThan(0);
    expect(words).toHaveLength(2);
    expect(Math.min(...words)).toBeGreaterThan(Math.max(...faces));
  });
});
