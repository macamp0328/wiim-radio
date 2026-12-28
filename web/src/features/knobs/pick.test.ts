import { describe, expect, it } from 'vitest';
import type { StationRow } from '../../api';
import { START } from './kept';
import { pickThree, placed } from './pick';
import { PLACES, type Spot } from './places';

// Nothing here reads the lineup: a station with no place is not offered, and a pull request that
// changes only onair/ does not run these checks before it is merged.
const row = (name: string, show?: string, slot = 1): StationRow =>
  ({ name, slot, on_now: show ? { start: 0, title: show } : undefined }) as StationRow;

const everyone = () => Object.keys(PLACES).map((name, i) => row(name, undefined, i + 1));
const names = (found: ReturnType<typeof pickThree>) => found.map((f) => f.station.name);
const at = (name: string, show?: string) => placed(row(name, show))?.spot;

describe('where each station is put (#275)', () => {
  const spots = Object.entries(PLACES).flatMap(([name, place]): [string, Spot][] => [
    [name, place],
    ...Object.entries(place.shows ?? {}).map(([show, spot]): [string, Spot] => [
      `${name}, ${show}`,
      spot,
    ]),
  ]);

  it.each(spots)('%s is between the ends, or talking', (_, spot) => {
    if (spot.talk) return;
    for (const value of [spot.tea, spot.odd]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it('ranges from 1 to 5', () => {
    for (const { range } of Object.values(PLACES)) expect([1, 2, 3, 4, 5]).toContain(range);
  });
});

describe('who steps out', () => {
  it('has three out before anybody has turned anything', () => {
    expect(names(pickThree(everyone(), START, false))).toHaveLength(3);
  });

  it('gives the nearest first, and keeps talk to its own side', () => {
    expect(names(pickThree(everyone(), { tea: 0, odd: 30 }, false))[0]).toBe('WFMT 98.7');
    expect(names(pickThree(everyone(), { tea: 100, odd: 100 }, false))[0]).toBe('KXLU 88.9');
    expect(names(pickThree(everyone(), { tea: 60, odd: 0 }, false))[0]).toBe('104.5 Dave FM');
    expect(names(pickThree(everyone(), START, true))).toEqual(['WUNC 91.5']);
    for (const tea of [0, 50, 100]) {
      expect(names(pickThree(everyone(), { tea, odd: 50 }, false))).not.toContain('WUNC 91.5');
    }
  });

  it('never offers a station nobody has placed', () => {
    expect(placed(row('WXXX 1.1'))).toBeNull();
    expect(pickThree([row('WXXX 1.1')], START, false)).toEqual([]);
  });

  it('moves a station for a programme its guide names, by the start of the name', () => {
    expect(at('WUNC 91.5')).toEqual(expect.objectContaining({ talk: true }));
    expect(at('WUNC 91.5', 'Back Porch Music Saturday')).toEqual({ tea: 18, odd: 48 });
    expect(at('WNCU 90.7', 'Democracy Now!')).toEqual({ talk: true });
    expect(at('WWOZ 90.7', 'Soul Power with Soul Sister')).toEqual({ tea: 76, odd: 52 });
    expect(at('KXLU 88.9', 'ALMA del Barrio')).toEqual({ tea: 74, odd: 58 });
    expect(at('WFMU 91.1', 'Fool’s Paradise')).toEqual({ tea: 76, odd: 90 });
  });

  it('leaves it at its usual place for any other show', () => {
    expect(placed(row('WXPN 88.5', 'The Post Sleepy Hollow Experience'))?.moved).toBe(false);
    expect(placed(row('WFMT 98.7', 'WFMT 98.7'))?.moved).toBe(false);
    expect(placed(row('KUTX 98.9'))?.moved).toBe(false);
  });
});
