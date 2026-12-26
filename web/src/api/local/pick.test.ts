import { describe, expect, it } from 'vitest';
import { BASE_NOW, sampleSet } from '../fixtures/sets';
import type { NowAnswer } from '../types';
import {
  chooseLocal,
  km,
  LOCAL_SLOT,
  LOCAL_STATIONS,
  type LocalStation,
  localName,
  onAKey,
  pickLocal,
  withLocal,
} from './pick';

const at = (lat: number, lon: number, city: string) => ({ lat, lon, city });
const DENVER = at(39.7, -105.0, 'Denver');
const DURHAM = at(36.0, -78.9, 'Durham');
/** Nevada's empty middle: no station's area holds it. */
const NOWHERE = at(39.5, -116.0, 'Eureka');

const made = (call: string, lat: number, reach: number): LocalStation => ({
  ...(LOCAL_STATIONS[0] as LocalStation),
  call,
  lat,
  lon: -100,
  reach_km: reach,
});

/** The public site's answer, to a visitor at `listener`. */
function answer(listener: NowAnswer['listener'], more: Partial<NowAnswer> = {}): NowAnswer {
  const { devices: _, ...now } = sampleSet('hosted').now;
  return { ...now, now: BASE_NOW, listener, ...more };
}

describe('which station a place gets', () => {
  it('is the nearest of those whose area holds it', () => {
    const list = [made('KFAR', 41, 300), made('KNEA', 40.2, 100), made('KSHY', 40.05, 2)];
    expect(pickLocal({ lat: 40, lon: -100 }, list)?.call).toBe('KNEA');
  });

  it('is none where no area reaches', () => {
    expect(pickLocal({ lat: 40, lon: -100 }, [made('KNEA', 42, 100)])).toBeNull();
    expect(pickLocal(NOWHERE)).toBeNull();
  });

  it('knows its distances', () => {
    // New York to Los Angeles
    expect(km({ lat: 40.71, lon: -74.01 }, { lat: 34.05, lon: -118.24 })).toBeCloseTo(3936, -2);
  });

  it.each([
    ['Denver', DENVER, 'KCFR'],
    ['Durham', DURHAM, 'WUNC'],
    ['New York', at(40.7, -74.0, 'New York'), 'WNYC'],
    ['Austin', at(30.3, -97.7, 'Austin'), 'KUT'],
  ])('finds the one you would expect near %s', (_, place, call) => {
    expect(pickLocal(place)?.call).toBe(call);
  });

  it('matches a station on a key by its whole call sign', () => {
    expect(onAKey('WUNC', [{ name: 'WUNC 91.5' }])).toBe(true);
    expect(onAKey('KUT', [{ name: 'KUTX 98.9' }])).toBe(false);
  });
});

describe('the key on an answer', () => {
  it('is the last row, on its own number, near the visitor and with nothing to save', () => {
    const before = answer(DENVER);
    const after = withLocal(before, chooseLocal(before));
    expect(after.stations.slice(0, -1)).toEqual(before.stations);
    expect(after.stations.at(-1)).toMatchObject({
      slot: LOCAL_SLOT,
      name: 'KCFR 90.1',
      city: 'NPR near Denver',
      kind: 'programme',
      logo: '',
      look: { white: true, frequency: 90.1 },
    });
  });

  it.each([
    ['abroad', answer(DENVER, { abroad: true })],
    ['with no place', answer(null)],
    ['with none in reach', answer(NOWHERE)],
    ['on the house’s page', { ...answer(DENVER), devices: [] }],
  ])('is not there %s', (_, now) => {
    expect(chooseLocal(now)).toBeNull();
    expect(withLocal(now, chooseLocal(now)).stations).toBe(now.stations);
  });

  it('changes nothing where the station is on a key already', () => {
    const now = answer(DURHAM);
    expect(chooseLocal(now)?.station.call).toBe('WUNC');
    expect(withLocal(now, chooseLocal(now)).stations).toBe(now.stations);
  });
});

describe('the list', () => {
  it('has about a hundred stations, and each name once', () => {
    expect(LOCAL_STATIONS.length).toBeGreaterThanOrEqual(60);
    expect(LOCAL_STATIONS.length).toBeLessThanOrEqual(110);
    const names = LOCAL_STATIONS.map(localName);
    expect(new Set(names).size).toBe(names.length);
  });

  it('plays over https alone, from nowhere of NPR’s', () => {
    for (const { call, url } of LOCAL_STATIONS) {
      expect(url, call).toMatch(/^https:\/\//);
      expect(new URL(url).hostname, call).not.toMatch(/(^|\.)npr\.org$/);
    }
  });
});
