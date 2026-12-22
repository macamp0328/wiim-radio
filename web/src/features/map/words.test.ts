import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { stationMark } from '../../theme';
import { routeLine } from './words';

describe('the letters on a chip', () => {
  it('are different for every station of the sample lineup', () => {
    const marks = sampleSet('padded').now.stations.map((s) => stationMark(s.name));
    expect(new Set(marks).size).toBe(marks.length);
  });
});

describe('the words under the map', () => {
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
    const said = routeLine({ station, tuning: false, to: 'house', listener, off: true });
    expect(said).not.toContain('\u2014');
  });
});
