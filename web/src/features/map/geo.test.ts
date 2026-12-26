// The country is real map data, so these hold it to real places: a map that is a little wrong is the
// kind of mistake nobody sees until a listener from there does (#434).
import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { STATES } from './country';
import { cross, fromLine, KM, onLand, onTheMap, placeOn, project } from './geo';

const NEW_YORK: [number, number] = [40.71, -74.01];
const LA: [number, number] = [34.05, -118.24];
const SEATTLE: [number, number] = [47.61, -122.33];
const MIAMI: [number, number] = [25.76, -80.19];
const CHICAGO: [number, number] = [41.88, -87.63];
const AUSTIN: [number, number] = [30.27, -97.74];

describe('the projection', () => {
  it.each([
    // Great circle distances in km.
    ['New York to Los Angeles', NEW_YORK, LA, 3936],
    ['Seattle to Miami', SEATTLE, MIAMI, 4397],
    ['Chicago to Austin', CHICAGO, AUSTIN, 1573],
  ])(
    'keeps the distance from %s, within 2%%',
    (_, a: [number, number], b: [number, number], km) => {
      const p = project(...a);
      const q = project(...b);
      const drawn = Math.hypot(p.x - q.x, p.y - q.y) / KM;
      expect(Math.abs(drawn - km) / km).toBeLessThan(0.02);
    },
  );

  it('lands every station of the lineup on the drawing', () => {
    for (const st of sampleSet('padded').now.stations) {
      const look = st.look as NonNullable<typeof st.look>;
      expect(placeOn(look.lat as number, look.lon as number).off, st.name).toBeNull();
    }
  });

  it.each([
    ['Denver', 39.74, -104.99],
    ['Atlanta', 33.75, -84.39],
    ['Kansas City', 39.1, -94.58],
    ['Boise', 43.62, -116.2],
  ])('has %s on land', (_, lat, lon) => {
    expect(onLand(project(lat, lon))).toBe(true);
  });

  it.each([
    ['the Gulf', 27, -90],
    ['the Atlantic off Carolina', 32, -75],
    ['the Pacific off Oregon', 44, -127],
  ])('has %s as water', (_, lat, lon) => {
    expect(onLand(project(lat, lon))).toBe(false);
  });

  it('writes the letters of the states on their own state', () => {
    const at = new Map(STATES.split(' ').map((s) => [s.split(',')[0], s.split(',').map(Number)]));
    for (const [letters, lat, lon] of [
      ['CO', 39, -105.5],
      ['TX', 31.5, -99.3],
      ['WA', 47.4, -120.4],
      ['GA', 32.6, -83.4],
    ] as const) {
      const [, x = 0, y = 0] = at.get(letters) ?? [];
      const p = project(lat, lon);
      expect(Math.hypot(x - p.x, y - p.y), letters).toBeLessThan(40);
    }
  });
});

describe('a listener off the map', () => {
  it.each([
    ['London', 51.5, -0.1, 'east'],
    ['Tokyo', 35.7, 139.7, 'west'],
    ['Honolulu', 21.3, -157.9, 'west'],
    ['Mexico City', 19.4, -99.1, 'south'],
  ])('%s is off to its own side', (_, lat, lon, side) => {
    expect(onTheMap(project(lat, lon))).toBe(false);
    expect(placeOn(lat, lon).off).toBe(side);
  });
});

describe('lines', () => {
  const p = (x: number, y: number) => ({ x, y });
  it('knows two that cross, and how far a point is from one', () => {
    expect(cross(p(0, 0), p(10, 10), p(0, 10), p(10, 0))).toBe(true);
    expect(cross(p(0, 0), p(10, 0), p(0, 5), p(10, 5))).toBe(false);
    expect(fromLine(p(5, 3), p(0, 0), p(10, 0))).toBeCloseTo(3);
    expect(fromLine(p(13, 4), p(0, 0), p(10, 0))).toBeCloseTo(5);
  });
});
