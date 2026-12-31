import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clock,
  describeDevice,
  formatWhen,
  hourLabel,
  isSong,
  needsLook,
  orProgramme,
  SONG_FILLER,
  safeHref,
  showName,
  songKey,
  songProgress,
  songWords,
  stateOf,
  thenLine,
} from './helpers';
import type { Device } from './types';

const plain = (text: string) => text.replace(/\s/g, ' ');
// A local time, so the tests mean the same thing in every time zone.
const at = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime() / 1000;
const NOW = new Date(2026, 11, 21, 15, 41);

describe('songs', () => {
  it('leaves out these filler words and no others', () => {
    expect([...SONG_FILLER].sort()).toEqual(['a', 'and', 'the']);
  });

  // The expected keys are what onair/saved.py (`normalize_song_key`) gives for the same songs,
  // because the page and the server must agree on what "already saved" means.
  it.each([
    ['The Cure', "Boys Don't Cry", 'boys cry cure don t'],
    ['Song (Remastered)', 'The Band', 'band song'],
    ['Hello feat. Ada', 'Bob', 'bob hello'],
    ['Beyoncé', 'Crazy in Love [Live]', 'beyonce crazy in love'],
    ['Slow Fire (Remastered)', 'Mina Okafor feat. Jules Reyes', 'fire mina okafor slow'],
    ['Rock & Roll', 'Ünter', 'rock roll unter'],
    ["Don't Stop", '', 'don stop t'],
    // Nothing is left once the filler goes: fall back to the plain title.
    ['The', '', 'the'],
    ['A and The', '', 'a and the'],
  ])('keys %j by %j as %j', (title, artist, key) => {
    expect(songKey(title, artist)).toBe(key);
  });

  it('matches one song however it is spelled', () => {
    expect(songKey('Hold the Light', 'The Velvet Cartographers')).toBe(
      songKey('hold the light (live)', 'Velvet Cartographers feat. Nobody'),
    );
    expect(songKey('Gold Hour', 'Teodoro Lim')).not.toBe(songKey('Gold Hour', 'Someone Else'));
  });

  it('never throws on what a feed might send', () => {
    expect(songWords(undefined)).toEqual([]);
    expect(songWords(null)).toEqual([]);
    expect(songKey(undefined, undefined)).toBe('');
    expect(songWords(42)).toEqual(['42']);
  });

  it('tells a song from a programme name or a note', () => {
    expect(isSong({ title: 'Hot Blooded' })).toBe(true);
    expect(isSong({ title: 'Here & Now', kind: 'programme' })).toBe(false);
    expect(isSong({ note: 'Feed unavailable' })).toBe(false);
    expect(isSong({ title: 'x', note: 'Feed unavailable' })).toBe(false);
    expect(isSong({})).toBe(false);
  });

  it('puts the programme in place of "Feed unavailable" where the guide knows it (#539)', () => {
    const on_now = { title: 'The Roadhouse', host: 'Greg Vandy', start: 0 };
    const row = orProgramme({ note: 'Feed unavailable', on_now });
    expect(row).toEqual({ title: 'The Roadhouse with Greg Vandy', kind: 'programme', on_now });
    expect(isSong(row)).toBe(false);
  });

  it('keeps every other row as it is', () => {
    const on_now = { title: 'The Roadhouse', start: 0 };
    for (const row of [
      { note: 'Feed unavailable' },
      { note: 'Nothing reported right now', on_now },
      { note: 'Commercial break', on_now },
      { title: 'Hot Blooded', on_now },
    ]) {
      expect(orProgramme(row)).toBe(row);
    }
  });
});

describe('safeHref', () => {
  it('lets plain web addresses through and nothing else', () => {
    expect(safeHref('https://example.org/a.png')).toBe('https://example.org/a.png');
    expect(safeHref('HTTP://example.org')).toBe('HTTP://example.org');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html;base64,AAAA')).toBeNull();
    expect(safeHref('//example.org/x')).toBeNull();
    // A logo the page holds (public/logos/): that one shape of a relative address, and no other.
    expect(safeHref('logos/kutx.webp')).toBe('logos/kutx.webp');
    expect(safeHref('logos/../api/now')).toBeNull();
    expect(safeHref('/logos/kutx.webp')).toBeNull();
    expect(safeHref('api/play/1')).toBeNull();
    expect(safeHref('')).toBeNull();
    expect(safeHref(undefined)).toBeNull();
    expect(safeHref(7)).toBeNull();
  });
});

describe('songProgress', () => {
  const song = { started: 1000, duration: 200 };

  it('measures by the clock it is given', () => {
    const p = songProgress(song, 1100);
    expect(p?.elapsed).toBe(100);
    expect(p?.left).toBe(100);
    expect(p?.part).toBe(0.5);
    expect(p?.late).toBe(false);
    expect(p?.hidden).toBe(false);
    expect(p?.label).toBe('About 2 minutes left');
  });

  it('words what is left in round minutes', () => {
    expect(songProgress(song, 1010)?.label).toBe('About 3 minutes left');
    expect(songProgress(song, 1120)?.label).toBe('About a minute left');
    expect(songProgress(song, 1180)?.label).toBe('Almost over');
    expect(songProgress(song, 1230)?.label).toBe('Song should be over');
  });

  it('turns late at 85 percent and goes away well after the end', () => {
    expect(songProgress(song, 1170)?.late).toBe(true);
    expect(songProgress(song, 1169)?.late).toBe(false);
    expect(songProgress(song, 1200 + 120)?.hidden).toBe(false);
    expect(songProgress(song, 1200 + 121)?.hidden).toBe(true);
  });

  it('keeps the part between 0 and 1 and hides a song that has not started', () => {
    expect(songProgress(song, 1500)?.part).toBe(1);
    expect(songProgress(song, 900)?.part).toBe(0);
    expect(songProgress(song, 900)?.hidden).toBe(false);
    expect(songProgress(song, 800)?.hidden).toBe(true);
  });

  it('is null for a station that gives no start or length', () => {
    expect(songProgress({}, 1000)).toBeNull();
    expect(songProgress({ started: 1000 }, 1100)).toBeNull();
    expect(songProgress({ duration: 100 }, 1100)).toBeNull();
  });
});

describe('time wording', () => {
  it('writes a time today as just the time', () => {
    expect(plain(clock(at(2026, 12, 21, 15, 41), { locale: 'en-US', now: NOW }))).toBe('3:41 PM');
  });

  it('puts the weekday in front when it was not today', () => {
    expect(plain(clock(at(2026, 12, 19, 9, 5), { locale: 'en-US', now: NOW }))).toBe('Sat 9:05 AM');
  });

  it('words a list time: today, this week, then the date', () => {
    const opts = { locale: 'en-US', now: NOW };
    expect(plain(formatWhen(at(2026, 12, 21, 8, 0), opts))).toBe('8:00 AM');
    expect(plain(formatWhen(at(2026, 12, 18, 20, 30), opts))).toBe('Fri 8:30 PM');
    expect(plain(formatWhen(at(2026, 12, 5, 20, 30), opts))).toBe('Dec 5, 8:30 PM');
  });

  it('takes a date string, and says nothing for nothing', () => {
    expect(formatWhen('', { locale: 'en-US' })).toBe('');
    expect(formatWhen(null)).toBe('');
    expect(formatWhen('not a date')).toBe('not a date');
    expect(
      plain(formatWhen(new Date(2026, 11, 21, 7, 15).toISOString(), { locale: 'en-US', now: NOW })),
    ).toBe('7:15 AM');
  });

  it('writes an hour for the Guide', () => {
    expect(plain(hourLabel(at(2026, 12, 21, 15), { locale: 'en-US' }))).toBe('3 PM');
  });

  it('names a show with its host', () => {
    expect(showName({ title: 'The Roadhouse', host: 'Greg Vandy' })).toBe(
      'The Roadhouse with Greg Vandy',
    );
    expect(showName({ title: 'Fresh' })).toBe('Fresh');
  });

  it('says what is on until and what comes next', () => {
    const opts = { locale: 'en-US', now: NOW };
    const on = { start: at(2026, 12, 21, 12), end: at(2026, 12, 21, 17), title: 'Laurie Gallardo' };
    const next = { start: at(2026, 12, 21, 17), end: at(2026, 12, 21, 19), title: 'Rick McNulty' };
    expect(plain(thenLine({ on_now: on, up_next: next }, opts))).toBe(
      'Until 5:00 PM, then Rick McNulty',
    );
    expect(
      plain(thenLine({ on_now: { ...on, usual: true }, up_next: { ...next, usual: true } }, opts)),
    ).toBe('Usually until 5:00 PM, then usually Rick McNulty');
    expect(plain(thenLine({ up_next: next }, opts))).toBe('At 5:00 PM: Rick McNulty');
    expect(thenLine({}, opts)).toBe('');
    expect(thenLine({ on_now: { start: 1, title: 'x', open: true } }, opts)).toBe('');
  });
});

describe('what puts times into words', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is made once for all the times of a list, and again once the page comes back into view', () => {
    const made = vi.spyOn(Intl, 'DateTimeFormat');
    const list = () => {
      for (let hour = 0; hour < 24; hour++) {
        clock(at(2026, 12, 22, hour, 30), { locale: 'en-CA', now: NOW }); // the weekday and the time
      }
    };
    list();
    expect(made).toHaveBeenCalledTimes(2);
    list();
    expect(made).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event('visibilitychange')); // the phone may be in another time zone by now
    list();
    expect(made).toHaveBeenCalledTimes(4);
  });

  it('says so when a time is none', () => {
    expect(clock(Number.NaN, { locale: 'en-US', now: NOW })).toContain('Invalid Date');
  });
});

describe('streamers', () => {
  const on: Device = { ip: '192.0.2.10', name: 'Deck', ok: true, leader: true };

  it('describes a streamer for its pill', () => {
    expect(describeDevice({ ...on, ok: false })).toEqual(['', 'offline']);
    expect(describeDevice(on)).toEqual(['synced', 'leads']);
    expect(describeDevice({ ...on, leader: false, synced: true })).toEqual(['synced', 'in sync']);
    expect(describeDevice({ ...on, leader: false })).toEqual(['', 'not in group']);
  });

  it('asks the leader what a follower is doing', () => {
    const leader: Device = { ...on, state: 'play' };
    // What a real follower sends while it plays the leader's sound.
    const follower: Device = {
      ...on,
      leader: false,
      state: 'stop',
      title: 'Unknown',
      grouped: true,
      synced: true,
    };
    expect(stateOf(leader, leader)).toBe('play');
    expect(stateOf(follower, leader)).toBe('play');
    expect(stateOf(follower, { ...leader, state: 'stop' })).toBe('stop');
    expect(stateOf(follower, { ...leader, ok: false })).toBeUndefined();
    expect(stateOf(follower, null)).toBeUndefined();
    expect(stateOf({ ...follower, ok: false }, leader)).toBeUndefined();
    // In a group, but not ours: nobody here knows what it plays.
    expect(stateOf({ ...follower, synced: false }, leader)).toBeUndefined();
    // On its own: it speaks for itself.
    const alone = { ...follower, grouped: false, synced: false };
    expect(stateOf({ ...alone, state: 'play' }, leader)).toBe('play');
    expect(stateOf(alone, leader)).toBe('stop');
  });

  it('says when a streamer that is on needs a look', () => {
    const presets = { behind: 2, of: 12, lines: [], checked: 0 };
    const firmware = { now: '2', was: '1', since: '', problems: ['changed'] };
    expect(needsLook(on)).toBe('');
    expect(needsLook({ ...on, presets })).toBe('presets behind');
    expect(needsLook({ ...on, presets, firmware })).toBe('firmware changed');
    expect(needsLook({ ...on, ok: false, presets })).toBe('');
  });
});
