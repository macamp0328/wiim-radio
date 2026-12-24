import { describe, expect, it } from 'vitest';
import { asHeard, behindLive, createHearing, FARTHEST_S, reachesAt } from './behind';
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

  it('never goes back to a song this listener has left', () => {
    const hearing = createHearing();
    expect(hearing(row, 10, 1005).title).toBe('Old');
    expect(hearing(row, 10, 1011).title).toBe('New');
    const later = { ...row, live_at: 1030 }; // the next answer puts the song off
    expect(hearing(later, 10, 1012).title).toBe('New');
    expect(hearing({ ...later, title: 'NEW' }, 10, 1013).title).toBe('NEW'); // only respelled
    const next = { ...later, title: 'Third', before: { title: 'New', artist: 'B' } };
    expect(hearing(next, 10, 1035).title).toBe('New');
    expect(hearing(next, 10, 1040).title).toBe('Third');
    expect(createHearing()(later, 10, 1012).title).toBe('Old'); // another listener's page
  });

  it('shows the badges that go with the song on the card', () => {
    const tree = [{ kind: 'tree' }] as unknown as Station['badges'];
    const earned = { ...row, badges: tree };
    expect(asHeard({ ...earned, before: { title: 'Old', badges: [] } }, 10, 1005).badges).toEqual(
      [],
    );
    expect(asHeard(earned, 10, 1005).badges).toBe(tree); // the same for both
  });

  it('never believes a distance out of reason', () => {
    expect(behindLive(row, 5000)).toBe(FARTHEST_S);
  });
});
