import { describe, expect, it } from 'vitest';
import { driftOf, moonIsOut, moonShade, skyAt, skyStyle } from './sky';

const NEW_YORK = { lat: 40.71, lon: -74.01 };
const at = (when: string, place: typeof NEW_YORK | null = NEW_YORK) =>
  skyAt(Date.parse(when), place);

describe('the sky over the listener', () => {
  it('has the sun where it stands', () => {
    // The solstices at noon by the sun: 90 less the latitude, and the tilt of the earth.
    const june = at('2026-06-21T12:58:00-04:00').sun;
    expect(june.altitude).toBeCloseTo(72.7, 0);
    expect(Math.abs(june.azimuth - 180)).toBeLessThan(3);
    expect(at('2026-12-21T11:54:00-05:00').sun.altitude).toBeCloseTo(25.9, 0);
    // An equinox: up in the east, down in the west.
    const up = at('2026-03-20T06:59:00-04:00').sun;
    expect(Math.abs(up.altitude)).toBeLessThan(1.5);
    expect(Math.abs(up.azimuth - 90)).toBeLessThan(2);
    expect(Math.abs(at('2026-03-20T19:08:00-04:00').sun.azimuth - 270)).toBeLessThan(2);
  });

  it('knows the moon: new on 12 August 2026 (an eclipse), full on 28 August', () => {
    const none = at('2026-08-12T17:37:00Z').phase;
    expect(Math.min(none, 1 - none)).toBeLessThan(0.02);
    expect(Math.abs(at('2026-08-28T04:18:00Z').phase - 0.5)).toBeLessThan(0.02);
  });

  it.each([
    ['2026-04-18T06:40:00-04:00', 'dawn', 'spring', 'petal'],
    ['2026-07-01T13:00:00-04:00', 'day', 'summer', 'mote'],
    ['2026-07-01T23:00:00-04:00', 'night', 'summer', 'firefly'],
    ['2026-10-20T18:05:00-04:00', 'dusk', 'autumn', 'leaf'],
    ['2026-12-25T22:00:00-05:00', 'night', 'winter', 'snow'],
  ])('%s is %s in %s, with %s in the air', (when, light, season, drift) => {
    const sky = at(when);
    expect(sky).toMatchObject({ light, season });
    expect(driftOf(sky)).toBe(drift);
  });

  it('is still a sky when nobody says where the listener is, and winter in July south of the line', () => {
    expect(at('2026-07-01T13:00:00-05:00', null).light).toBe('day');
    expect(at('2026-07-01T13:00:00Z', { lat: -33.9, lon: 151.2 }).season).toBe('winter');
  });
});

describe('the way the cover comes', () => {
  it('is from the east in the morning, from above at noon and from the west in the evening', () => {
    const x = (when: string) => skyStyle(at(when))['--sky-x'];
    expect(x('2026-04-18T07:00:00-04:00')).toBeGreaterThan(0.8);
    expect(Math.abs(Number(x('2026-06-21T12:58:00-04:00')))).toBeLessThan(0.1);
    expect(x('2026-04-18T19:00:00-04:00')).toBeLessThan(-0.8);
  });

  it('throws its shadow away from the sun, longest when that is low', () => {
    const shade = (when: string) => Number(skyStyle(at(when))['--sky-shade']);
    expect(shade('2026-04-18T07:00:00-04:00')).toBeLessThan(-0.8);
    expect(shade('2026-04-18T19:00:00-04:00')).toBeGreaterThan(0.8);
    expect(Math.abs(shade('2026-06-21T12:58:00-04:00'))).toBeLessThan(0.1);
  });

  it('is the moon only when it is out: else from under the horizon, where the sun is', () => {
    const none = at('2026-08-12T23:30:00-04:00');
    expect(none.moon.altitude).toBeLessThan(0);
    expect(moonIsOut(none)).toBe(false);
    expect(skyStyle(none)['--sky-y']).toBeGreaterThan(0);
    const full = at('2026-08-28T01:00:00-04:00');
    expect(moonIsOut(full)).toBe(true);
    expect(skyStyle(full)['--sky-y']).toBeLessThan(0);
    expect(moonIsOut(at('2026-08-24T18:00:00-04:00'))).toBe(false); // out, but in daylight
  });
});

it('has snow only where winters bring it', () => {
  const when = '2026-12-25T22:00:00-05:00';
  expect(driftOf(at(when))).toBe('snow');
  expect(driftOf(at(when, { lat: 25.76, lon: -80.19 }))).toBe('leaf');
});

it('draws the dark of the moon: all of it when new, none when full, the left half as it grows', () => {
  expect(moonShade(0)).toBe('M50 0A50 50 0 0 0 50 100A50 50 0 0 0 50 0Z');
  expect(moonShade(0.5)).toBe('M50 0A50 50 0 0 1 50 100A50 50 0 0 0 50 0Z');
  expect(moonShade(0.25)).toBe('M50 0A50 50 0 0 0 50 100A0 50 0 0 1 50 0Z');
});
