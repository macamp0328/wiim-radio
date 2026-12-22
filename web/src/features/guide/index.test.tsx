import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, type SampleSet, type SampleSetName } from '../../api';
import { BASE_NOW } from '../../api/fixtures/sets';
import Guide from './index';
import { afterRestart, guidelessStore, sampleWith } from './samples';
import { GUIDE_RETRY_MS, GUIDE_WAIT_MS, NAMES_PX, PX_PER_HOUR } from './scale';

/** 3:40 PM on 21 Dec 2026 by this machine's clock. */
const NOW = new Date(2026, 11, 21, 15, 40).getTime() / 1000;
/** A time in a sample set's own clock that the page will show `minutes` from NOW. */
const mins = (minutes: number) => BASE_NOW + minutes * 60;

function show(set: SampleSetName | SampleSet = 'house') {
  const s = createSampleStore({ set, clock: () => NOW });
  const view = render(
    <OnAirProvider store={s.store}>
      <Guide />
    </OnAirProvider>,
  );
  return { ...s, ...view };
}

/** KEXP's row holds two shows: 3:00 to 4:00 (on now) and 4:00 to 6:00. */
const twoShows = () =>
  sampleWith((guide) => {
    const row = guide.stations[1];
    if (!row) return;
    row.shows = [
      { start: mins(-40), end: mins(20), title: 'The Afternoon Show', host: 'Larry Mizell' },
      { start: mins(20), end: mins(140), title: 'Drive Time', host: 'DJ Riz' },
    ];
  });

const blocks = (root: ParentNode, slot: number) =>
  Array.from(root.querySelectorAll<HTMLElement>(`[data-slot-row="${slot}"] .guide-show`));

const plate = () => document.querySelector('.guide-plate') as HTMLElement;

afterEach(() => {
  vi.useRealTimers();
});

describe('the grid', () => {
  it('has a row for every station, named, with the playing one marked', () => {
    const { container } = show('padded');
    expect(container.querySelectorAll('.guide-row')).toHaveLength(18);
    const playing = container.querySelector('.guide-name[data-playing]');
    expect(playing?.textContent).toContain('The Current');
    expect(playing?.textContent).toContain('playing');
    // Each row wears its station's own colours.
    const row = container.querySelector<HTMLElement>('[data-slot-row="1"]');
    expect(row?.style.getPropertyValue('--st-face')).toContain('oklch');
  });

  it('draws a name without its frequency, as its key does, and reads it out whole', () => {
    const { container } = show(twoShows());
    const name = container.querySelector('[data-slot-row="2"] .guide-name');
    expect(name?.querySelector('[aria-hidden="true"]:not(i)')?.textContent).toBe('KEXP');
    expect(name?.querySelector('.visually-hidden')?.textContent).toBe('KEXP 90.3');
  });

  it('puts a show where its hours are, and the now line at now', () => {
    const { container } = show(twoShows());
    // The grid starts at 2 PM, so a show from 3:00 to 4:00 starts an hour in.
    const [on, next] = blocks(container, 2);
    expect(on?.style.left).toBe(`${NAMES_PX + PX_PER_HOUR + 3}px`);
    expect(on?.style.width).toBe(`${PX_PER_HOUR - 5}px`);
    expect(next?.style.left).toBe(`${NAMES_PX + 2 * PX_PER_HOUR + 3}px`);
    const nowAt = `${NAMES_PX + Math.round((100 / 60) * PX_PER_HOUR)}px`;
    expect(container.querySelector<HTMLElement>('.guide-now')?.style.left).toBe(nowAt);
    expect(container.querySelector('.guide-corner')?.textContent).toMatch(/^Now (3|15):40$/);
  });

  it('outlines the shows that are on, and only those', () => {
    const { container } = show(twoShows());
    const [on, next] = blocks(container, 2);
    expect(on).toHaveAttribute('data-live', 'true');
    expect(next).not.toHaveAttribute('data-live');
  });

  it('gives the grid in words: what is on now and next for each station', () => {
    show(twoShows());
    const list = screen.getByRole('list', { name: 'On now and next' });
    expect(within(list).getByText(/^KEXP.*Now The Afternoon Show with Larry Mizell/)).toBeTruthy();
    expect(within(list).getByText(/next at .*Drive Time with DJ Riz$/)).toBeTruthy();
  });
});

describe('tapping', () => {
  it('says what a show is and when, and starts nothing', async () => {
    const { container, server, audio } = show(twoShows());
    expect(plate().textContent).toContain('Tap a show for more');
    expect(plate().textContent).toContain("Times are your phone's own");
    const [, next] = blocks(container, 2);
    await act(async () => fireEvent.click(next as HTMLElement));
    expect(plate().textContent).toMatch(/KEXP.*: Drive Time with DJ Riz/);
    expect(plate().textContent).toMatch(/(4:00\sPM|16:00) to (6:00\sPM|18:00)/);
    expect(next).toHaveAttribute('aria-current', 'true');
    // It only shows: nothing was asked to play, here or in the house.
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
    expect(audio.log).toEqual([]);
  });

  it('announces politely, and leaves the status role to the toast', () => {
    show();
    expect(plate()).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('wraps a name before its number, not inside it', () => {
    const { container } = show();
    const name = container.querySelector('[data-slot-row="3"] .guide-name > span');
    expect(name?.innerHTML).toBe('KCRW Eclectic<wbr>24');
  });

  it('has no button on a station name', () => {
    const { container } = show();
    expect(container.querySelector('.guide-name button')).toBeNull();
    expect(screen.getAllByRole('button').every((b) => b.classList.contains('guide-show'))).toBe(
      true,
    );
  });
});

describe('by keyboard', () => {
  it('has one Tab stop, on what is playing, and arrows move between shows', () => {
    const { container } = show(twoShows());
    const stops = () => container.querySelectorAll('.guide-show[tabindex="0"]');
    expect(stops()).toHaveLength(1);
    expect(stops()[0]?.closest('[data-slot-row]')).toHaveAttribute('data-slot-row', '4');
    const [on, next] = blocks(container, 2);
    act(() => on?.focus());
    fireEvent.keyDown(on as HTMLElement, { key: 'ArrowRight' });
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('tabindex', '0');
    expect(stops()).toHaveLength(1);
    fireEvent.keyDown(next as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement?.closest('[data-slot-row]')).toHaveAttribute(
      'data-slot-row',
      '1',
    );
  });
});

describe('a station with no schedule', () => {
  it('has a quiet empty row, not an error', () => {
    const set = sampleWith((guide) => {
      Object.assign(guide.stations[1] ?? {}, { state: 'none', shows: [] });
      Object.assign(guide.stations[2] ?? {}, { state: 'failing', shows: [] });
    });
    const { container } = show(set);
    for (const slot of [2, 3]) {
      const row = container.querySelector(`[data-slot-row="${slot}"]`);
      expect(row?.querySelector('.guide-show')).toBeNull();
      expect(row?.querySelector('.guide-empty')).toBeNull();
      expect(row?.querySelector('.visually-hidden')?.textContent).toBe(
        set.guide.stations[slot - 1]?.name,
      );
    }
    expect(plate().textContent).toContain('Tap a show for more');
  });
});

describe('while the schedules are being read', () => {
  it('says so row by row and under the grid', () => {
    const { container } = show(afterRestart());
    const rows = container.querySelectorAll('.guide-row');
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) expect(row.textContent).toContain('Reading the schedule');
    expect(plate().textContent).toContain('Reading the schedules');
  });

  it('says so before the first answer, with a row for every station in the lineup', () => {
    const store = guidelessStore('loading');
    const { container } = render(
      <OnAirProvider store={store}>
        <Guide />
      </OnAirProvider>,
    );
    expect(container.querySelectorAll('.guide-empty').length).toBe(
      store.getSnapshot().stations.length,
    );
    expect(plate().textContent).toContain('Reading the schedules');
    store.destroy();
  });

  it('asks again soon, and the shows arrive', async () => {
    vi.useFakeTimers();
    const set = afterRestart();
    const { container, server } = show(set);
    await act(() => vi.advanceTimersByTimeAsync(10));
    const asks = () => server.calls.filter((c) => c === 'GET /api/guide').length;
    expect(asks()).toBe(1);
    set.guide.ready = true;
    set.guide.stations[0] = {
      slot: 1,
      name: 'KUTX 98.9',
      state: 'ok',
      scraped: false,
      shows: [{ start: mins(-10), end: mins(50), title: 'Laurie Gallardo' }],
    };
    await act(() => vi.advanceTimersByTimeAsync(GUIDE_WAIT_MS));
    expect(asks()).toBe(2);
    expect(blocks(container, 1)).toHaveLength(1);
    expect(plate().textContent).toContain('Tap a show for more');
  });
});

describe('when it will not load', () => {
  it('says so under the grid and keeps trying', async () => {
    vi.useFakeTimers();
    let asks = 0;
    const store = guidelessStore('failed', () => asks++);
    const { container } = render(
      <OnAirProvider store={store}>
        <Guide />
      </OnAirProvider>,
    );
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(plate().textContent).toContain('Could not load the guide');
    expect(plate().textContent).toContain('Is the dashboard still running on the Mac?');
    expect(container.querySelector('.guide-empty')).toBeNull();
    expect(asks).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(GUIDE_RETRY_MS));
    expect(asks).toBe(2);
    expect(plate().textContent).toContain('Could not load the guide');
    store.destroy();
  });
});
