import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { chipMark, routeLine, timeIn, timeLine, zonePills } from './words';

/** 21 Dec 2026, 18:17 UTC: 12:17 in Minneapolis, as screen G has it. */
const NOON = Date.UTC(2026, 11, 21, 18, 17) / 1000;
/** The same clock time in July, when the zones are on summer time. */
const SUMMER = Date.UTC(2026, 6, 21, 17, 17) / 1000;

describe('a chip mark', () => {
  it.each([
    ['KEXP 90.3', 'EXP'],
    ['WXPN 88.5', 'XPN'],
    ['WFUV 90.7', 'FUV'],
    ['KCRW Eclectic24', 'CRW'],
    ['The Current', 'TC'],
    ['104.5 Dave FM', 'DFM'],
    ['Radio', 'RAD'],
    ['Big Little Radio Company', 'BLR'],
  ])('%s is %s', (name, mark) => {
    expect(chipMark(name)).toBe(mark);
  });

  it('is different for every station of the sample lineup', () => {
    const marks = sampleSet('padded').now.stations.map((s) => chipMark(s.name));
    expect(new Set(marks).size).toBe(marks.length);
  });
});

describe("a station's time", () => {
  it('is the time in its own zone', () => {
    expect(timeIn('America/Chicago', NOON)).toEqual({
      time: '12:17',
      period: 'PM',
      hour: 12,
      offset: -360,
      short: 'CT',
    });
    expect(timeIn('America/Los_Angeles', NOON)).toMatchObject({ time: '10:17', period: 'AM' });
    expect(timeIn('America/New_York', NOON)).toMatchObject({ time: '1:17', short: 'ET' });
  });

  it('follows summer time and keeps the short name', () => {
    expect(timeIn('America/Chicago', SUMMER)).toMatchObject({
      time: '12:17',
      offset: -300,
      short: 'CT',
    });
  });

  it('handles midnight', () => {
    expect(timeIn('UTC', Date.UTC(2026, 11, 21, 0, 5) / 1000)).toMatchObject({
      time: '12:05',
      period: 'AM',
      hour: 0,
      offset: 0,
    });
  });

  it('is nothing for a zone nobody knows', () => {
    expect(timeIn('Mars/Olympus', NOON)).toBeNull();
    expect(timeIn('', NOON)).toBeNull();
  });

  it('makes one pill for each, from west to east', () => {
    const pills = zonePills(
      [
        'America/New_York',
        'America/Chicago',
        'America/Los_Angeles',
        'America/Detroit',
        'America/Denver',
        'America/Chicago',
        'Nowhere/Town',
      ],
      NOON,
    );
    expect(pills.map((p) => `${p.label} ${p.time}`)).toEqual([
      'PT 10:17',
      'MT 11:17',
      'CT 12:17',
      'ET 1:17',
    ]);
  });
});

describe('the words under the map', () => {
  const at = (zone: string, when = NOON) =>
    timeIn(zone, when) as NonNullable<ReturnType<typeof timeIn>>;

  it('says the time there, and how far that is from here', () => {
    expect(timeLine(at('America/Chicago'), 0)).toBe(
      "It's 12:17 in the afternoon there, 6 hours behind you.",
    );
    expect(timeLine(at('America/Chicago'), -420)).toBe(
      "It's 12:17 in the afternoon there, 1 hour ahead of you.",
    );
    expect(timeLine(at('America/Chicago'), -360)).toBe(
      "It's 12:17 in the afternoon there, the same time as yours.",
    );
    expect(timeLine(at('America/Los_Angeles'), 330)).toBe(
      "It's 10:17 in the morning there, 13.5 hours behind you.",
    );
  });

  it.each([
    [2, 'at night'],
    [9, 'in the morning'],
    [15, 'in the afternoon'],
    [19, 'in the evening'],
    [23, 'at night'],
  ])('calls %i o clock %s', (hour, words) => {
    expect(timeLine(at('UTC', Date.UTC(2026, 11, 21, hour) / 1000), 0)).toContain(words);
  });

  const station = { name: 'The Current', city: 'Minneapolis' };
  const listener = { city: 'Sampleton' };

  it('claims a route only when there is a place to route to', () => {
    const base = { station, tuning: false, to: 'house' as const, off: false };
    expect(routeLine({ ...base, listener })).toBe('Minneapolis to your house, over the internet.');
    expect(routeLine({ ...base, to: 'phone', listener })).toBe(
      'Minneapolis to your phone, over the internet.',
    );
    expect(routeLine({ ...base, listener: null })).toBe('The Current, from Minneapolis.');
    expect(routeLine({ ...base, station: null, listener })).toBe(
      'Nothing is playing. Tap a station to bring it in.',
    );
    expect(routeLine({ ...base, tuning: true, listener })).toBe(
      'Tuning in The Current from Minneapolis.',
    );
  });

  it('says where the network puts somebody who is off the map', () => {
    expect(
      routeLine({ station, tuning: false, to: 'house', listener: { city: 'Farville' }, off: true }),
    ).toBe(
      'Minneapolis to your house, over the internet. Your network puts you near Farville, off this map.',
    );
  });

  it('has no em dash anywhere', () => {
    const said = [
      timeLine(at('America/Chicago'), 0),
      routeLine({ station, tuning: false, to: 'house', listener, off: true }),
    ].join(' ');
    expect(said).not.toContain('\u2014');
  });
});
