import { describe, expect, it } from 'vitest';
import { asHeard, behindLive, FARTHEST_S, reachesAt } from './behind';
import type { Station } from './types';

const row = {
  slot: 1,
  title: 'New',
  artist: 'B',
  album: 'Of the new one',
  art_large: 'https://example.org/new-large.jpg',
  started: 990,
  live_at: 1000,
  starts_behind: 10,
  before: { title: 'Old', artist: 'A' },
} as Station;

describe('the song a listener hears (#273)', () => {
  it('goes over to the new song when this listener comes to it', () => {
    expect(asHeard(row, behindLive(row, null), 1009).title).toBe('Old');
    expect(asHeard(row, behindLive(row, null), 1010)).toBe(row);
  });

  it('shows two listeners different songs at one moment', () => {
    expect(asHeard(row, behindLive(row, 1), 1015).title).toBe('New');
    expect(asHeard(row, behindLive(row, 20), 1015).title).toBe('Old');
  });

  it('keeps nothing of the new song on the old one', () => {
    const old = asHeard(row, 10, 1005);
    expect(old.artist).toBe('A');
    expect(old.album).toBeUndefined();
    expect(old.started).toBeUndefined();
    expect(old.art_large).toBeUndefined();
    expect(old.slot).toBe(1);
  });

  it('changes at once where something is not known', () => {
    const { starts_behind: _, ...unmeasured } = row;
    expect(behindLive(unmeasured, 5)).toBeNull();
    expect(asHeard(unmeasured, null, 0)).toBe(unmeasured);
    const { before: __, ...alone } = row;
    expect(reachesAt(alone, 10)).toBeNull();
    const { live_at: ___, ...untimed } = row;
    expect(reachesAt(untimed, 10)).toBeNull();
  });

  it('never believes a distance out of reason', () => {
    expect(behindLive(row, 5000)).toBe(FARTHEST_S);
  });
});
