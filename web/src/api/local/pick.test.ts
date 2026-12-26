import { describe, expect, it } from 'vitest';
import { BASE_NOW, sampleSet } from '../fixtures/sets';
import type { NowAnswer } from '../types';
import {
  chooseLocal,
  LOCAL_SLOT,
  LOCAL_STATIONS,
  localName,
  localRow,
  onAKey,
  withLocal,
} from './pick';

/** The public site's answer, to a visitor in `state`. */
function answer(state: string | undefined, more: Partial<NowAnswer> = {}): NowAnswer {
  const { devices: _, ...now } = sampleSet('hosted').now;
  return { ...now, now: BASE_NOW, state, ...more };
}

describe('which station a state gets', () => {
  it.each([
    ['CO', 'KCFR', 'NPR for Colorado'],
    ['NY', 'WNYC', 'NPR for New York'],
    ['TX', 'KUHF', 'NPR for Texas'],
    ['DC', 'WAMU', 'NPR for D.C.'],
  ])('is its own in %s', (state, call, words) => {
    const station = chooseLocal(answer(state));
    expect(station?.call).toBe(call);
    expect(station && localRow(station).city).toBe(words);
  });

  // no stream passed (Mississippi, North Dakota), no station of its own (New Jersey), not a state
  it.each(['MS', 'ND', 'NJ', 'PR', 'ZZ'])('is none in %s', (state) => {
    expect(chooseLocal(answer(state))).toBeNull();
  });

  it('matches a station on a key by its whole call sign', () => {
    expect(onAKey('WUNC', [{ name: 'WUNC 91.5' }])).toBe(true);
    expect(onAKey('KUT', [{ name: 'KUTX 98.9' }])).toBe(false);
  });
});

describe('the key on an answer', () => {
  it('is the last row, on its own number, named for the state and with nothing to save', () => {
    const before = answer('CO');
    const after = withLocal(before, chooseLocal(before));
    expect(after.stations.slice(0, -1)).toEqual(before.stations);
    expect(after.stations.at(-1)).toMatchObject({
      slot: LOCAL_SLOT,
      name: 'KCFR 90.1',
      city: 'NPR for Colorado',
      artist: 'Denver',
      kind: 'programme',
      logo: '',
      look: { white: true, frequency: 90.1 },
    });
  });

  it.each([
    ['abroad', answer('CO', { abroad: true })],
    ['with no state', answer(undefined)],
    ['in a state with none', answer('MS')],
    ['on the house’s page', { ...answer('CO'), devices: [] }],
  ])('is not there %s', (_, now) => {
    expect(chooseLocal(now)).toBeNull();
    expect(withLocal(now, chooseLocal(now)).stations).toBe(now.stations);
  });

  it('changes nothing in North Carolina, where the station is on a key already', () => {
    const now = answer('NC');
    expect(chooseLocal(now)?.call).toBe('WUNC');
    expect(withLocal(now, chooseLocal(now)).stations).toBe(now.stations);
  });
});

describe('the list', () => {
  it('has one station at most for each state and DC', () => {
    expect(LOCAL_STATIONS.length).toBeGreaterThanOrEqual(45);
    expect(LOCAL_STATIONS.length).toBeLessThanOrEqual(51);
    expect(new Set(LOCAL_STATIONS.map((s) => s.state)).size).toBe(LOCAL_STATIONS.length);
    expect(new Set(LOCAL_STATIONS.map(localName)).size).toBe(LOCAL_STATIONS.length);
  });

  it('plays over https alone, from nowhere of NPR’s', () => {
    for (const { call, url } of LOCAL_STATIONS) {
      expect(url, call).toMatch(/^https:\/\//);
      expect(new URL(url).hostname, call).not.toMatch(/(^|\.)npr\.org$/);
    }
  });
});
