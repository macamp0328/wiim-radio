// Miles picked face and letters so that a station can be chosen by reading (#365): no name may be
// covered, by a neighbour's face, hat or number, at any width, with all 17 stations.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { stationMark } from '../../theme';
import type { Box } from './counts';
import { type Chip, dress, eyesBox, numberWide, tagBox } from './dressing';
import { MAP_WIDTH } from './geo';
import { unitFor } from './measure';
import { chipSizes, KEY_ROOM, layOut, type Site } from './spread';

const set = sampleSet('house');
const HOME = set.now.listener ?? null;
const SITES: Site[] = set.now.stations.flatMap((s) =>
  s.look ? [{ id: s.name, lat: s.look.lat, lon: s.look.lon }] : [],
);

const clash = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Everything that lies over a name, a number or a neighbour's eyes, for one picture. */
function covered(wide: number, onAir: string, count: number | null): string[] {
  const unit = unitFor(wide);
  const { spots, top, height } = layOut(SITES, HOME, chipSizes(unit));
  const px = wide / MAP_WIDTH;
  const chips: Chip[] = [...spots].map(([id, { chip }]) => ({
    id,
    x: chip.x * px,
    y: (chip.y - top) * px,
    big: id === onAir,
    mark: stationMark(id),
    count,
  }));
  const dressed = dress(chips, { left: -3, top: -3, right: wide + 3, bottom: height * px + 3 }, [
    { left: 0, top: height * px - KEY_ROOM.height, right: KEY_ROOM.width, bottom: height * px },
  ]);
  const words = chips.flatMap((c) => {
    const d = dressed.get(c.id);
    const tag = { of: c.id, what: 'name', box: tagBox(c, d?.shift ?? 0) };
    if (!d?.number) return [tag];
    const { x, y } = d.number;
    const left = c.x + x;
    const box = { left, top: c.y + y, right: left + numberWide(count ?? 0), bottom: c.y + y + 15 };
    return [tag, { of: c.id, what: 'number', box }];
  });
  const bad: string[] = [];
  // The Screensaver key lies over everything in its corner.
  const key = { left: 3, top: height * px - 55, right: KEY_ROOM.width, bottom: height * px - 9 };
  for (const a of words) if (clash(a.box, key)) bad.push(`${a.of}'s ${a.what} under the key`);
  words.forEach((a, i) => {
    for (const b of words.slice(i + 1)) {
      if (clash(a.box, b.box)) bad.push(`${a.of}'s ${a.what} on ${b.of}'s ${b.what}`);
    }
    for (const c of chips) {
      if (c.id !== a.of && clash(a.box, eyesBox(c))) bad.push(`${a.of}'s ${a.what} on ${c.id}`);
    }
  });
  return bad;
}

// The drawing's own width on screens 320, 390 and 427 wide, in the column of a phone on its side
// (568 and 897) and of a laptop (1180 and 1440).
const WIDTHS = [260, 274, 295, 322, 335, 365, 310, 388];

describe('no name is covered (#365)', () => {
  it('is over the real lineup', () => {
    expect(SITES).toHaveLength(17);
  });

  it.each(WIDTHS)('with the drawing %i px wide, whichever station is on air', (wide) => {
    const all = SITES.flatMap(({ id }) => covered(wide, id, null).map((bad) => `${id} on: ${bad}`));
    expect(all).toEqual([]);
  });

  it.each(WIDTHS)('with a number by every station, %i px wide', (wide) => {
    // All 17 with a three-figure number is more than a small map holds clear of every eye, so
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
