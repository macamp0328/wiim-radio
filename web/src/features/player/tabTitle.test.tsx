import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OnAirSample, SITE_NAME, type StationRow } from '../../api';
import Player from './index';
import { type Heard, tabTitle } from './tabTitle';

const row = (extra: Partial<StationRow> = {}) =>
  ({
    slot: 1,
    name: 'KEXP',
    city: 'Seattle',
    stale: false,
    title: 'Song',
    artist: 'Artist',
    ...extra,
  }) as StationRow;

const show = { start: 0, title: 'The Morning Show' };

/** The house plays this row. */
const house = (st: StationRow | null, extra: Partial<Heard> = {}): Heard => ({
  place: 'house',
  cast: {
    there: false,
    phase: 'off',
    tv: null,
    status: null,
    name: null,
    note: null,
    volume: null,
  },
  playing: st,
  stations: st ? [st] : [],
  phone: { slot: null, status: 'stopped' },
  connection: 'ok',
  ...extra,
});

/** This phone holds the row's station. */
const phone = (status: Heard['phone']['status'], st = row()): Heard => ({
  place: 'phone',
  cast: {
    there: false,
    phase: 'off',
    tv: null,
    status: null,
    name: null,
    note: null,
    volume: null,
  },
  playing: status === 'error' ? null : st,
  stations: [st],
  phone: { slot: st.slot, status },
  connection: 'ok',
});

describe('the tab title', () => {
  it('says the song first, then the artist and the station', () => {
    expect(tabTitle(house(row()))).toBe('Song · Artist · KEXP');
    expect(tabTitle(phone('playing'))).toBe('Song · Artist · KEXP');
    // on its way, or coming back from a drop
    expect(tabTitle(phone('loading'))).toBe('Song · Artist · KEXP');
    expect(tabTitle(house(row({ artist: undefined })))).toBe('Song · KEXP');
  });

  it('says the programme for a programme, and never its schedule over it', () => {
    const st = row({ kind: 'programme', title: 'Night Flight', artist: undefined, on_now: show });
    expect(tabTitle(house(st))).toBe('Night Flight · KEXP');
  });

  it('says the show or the station in a break', () => {
    const quiet = { title: undefined, artist: undefined };
    expect(tabTitle(house(row({ ...quiet, on_now: show })))).toBe('The Morning Show · KEXP');
    expect(tabTitle(house(row({ ...quiet, show: 'Roadhouse', on_now: show })))).toBe(
      'Roadhouse · KEXP',
    );
    expect(tabTitle(house(row({ ...quiet, on_now: { ...show, always: true } })))).toBe('KEXP');
    expect(tabTitle(house(row({ ...quiet, note: 'Feed unavailable' })))).toBe('KEXP');
    // once is enough
    expect(tabTitle(house(row({ ...quiet, show: 'KEXP' })))).toBe('KEXP');
  });

  it('never says a song that may be long over', () => {
    expect(tabTitle(house(row({ stale: true })))).toBe('KEXP');
    expect(tabTitle(house(row({ stale: true, on_now: show })))).toBe('The Morning Show · KEXP');
    expect(tabTitle(house(row(), { connection: 'down' }))).toBe('KEXP');
  });

  it("is the site's name when nothing is heard", () => {
    expect(tabTitle(house(null))).toBe(SITE_NAME);
    expect(tabTitle(phone('paused'))).toBe(SITE_NAME);
    expect(tabTitle(phone('error'))).toBe(SITE_NAME);
    expect(tabTitle({ ...phone('stopped'), playing: null })).toBe(SITE_NAME);
    // the house plays, but this phone is what is chosen
    expect(tabTitle(house(row(), { place: 'phone' }))).toBe(SITE_NAME);
  });

  it('follows this phone while the house is chosen and quiet', () => {
    expect(tabTitle({ ...phone('playing'), place: 'house', playing: null })).toBe(
      'Song · Artist · KEXP',
    );
  });

  it('is put on the document, and taken off again', () => {
    document.title = SITE_NAME;
    const { unmount } = render(
      <OnAirSample set="house">
        <Player />
      </OnAirSample>,
    );
    expect(document.title).not.toBe(SITE_NAME);
    expect(document.title).toContain(' · ');
    unmount();
    expect(document.title).toBe(SITE_NAME);
  });
});
