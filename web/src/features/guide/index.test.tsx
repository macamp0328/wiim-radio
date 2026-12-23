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
    const row = guide.stations[2];
    if (!row) return;
    row.shows = [
      { start: mins(-40), end: mins(20), title: 'The Afternoon Show', host: 'Larry Mizell' },
      { start: mins(20), end: mins(140), title: 'Drive Time', host: 'DJ Riz' },
    ];
  });

const blocks = (root: ParentNode, slot: number) =>
  Array.from(root.querySelectorAll<HTMLElement>(`[data-slot-row="${slot}"] .guide-show`));

const plate = () => document.querySelector('.guide-plate') as HTMLElement;
const nameKey = (name: string) => screen.getByRole('button', { name: `Play ${name}` });
const played = (calls: string[]) => calls.filter((c) => c.startsWith('POST'));

afterEach(() => {
  vi.useRealTimers();
});

describe('the grid', () => {
  it('has a row for every station, named, with the playing one marked', () => {
    const { container } = show('padded');
    expect(container.querySelectorAll('.guide-row')).toHaveLength(18);
    const playing = container.querySelector('.guide-tune[data-playing]');
    expect(playing).toHaveAccessibleName('Play The Current');
    expect(playing).toHaveAttribute('aria-pressed', 'true');
    // Each row wears its station's own colours.
    const row = container.querySelector<HTMLElement>('[data-slot-row="1"]');
    expect(row?.style.getPropertyValue('--st-face')).toContain('oklch');
  });

  it('draws a name without its frequency, as its key does, and reads it out whole', () => {
    const { container } = show(twoShows());
    const name = container.querySelector('[data-slot-row="3"] .guide-tune');
    expect(name?.querySelector('span[aria-hidden="true"]')?.textContent).toBe('KEXP');
    expect(name).toHaveAccessibleName('Play KEXP 90.3');
  });

  it('puts a show where its hours are, and the now line at now', () => {
    const { container } = show(twoShows());
    // The grid starts at 2 PM, so a show from 3:00 to 4:00 starts an hour in.
    const [on, next] = blocks(container, 3);
    expect(on?.style.left).toBe(`${NAMES_PX + PX_PER_HOUR + 3}px`);
    expect(on?.style.width).toBe(`${PX_PER_HOUR - 5}px`);
    expect(next?.style.left).toBe(`${NAMES_PX + 2 * PX_PER_HOUR + 3}px`);
    const nowAt = `${NAMES_PX + Math.round((100 / 60) * PX_PER_HOUR)}px`;
    expect(container.querySelector<HTMLElement>('.guide-now')?.style.left).toBe(nowAt);
    expect(container.querySelector('.guide-corner')?.textContent).toMatch(/^Now (3|15):40$/);
  });

  it('outlines the shows that are on, and only those', () => {
    const { container } = show(twoShows());
    const [on, next] = blocks(container, 3);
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
    const [, next] = blocks(container, 3);
    await act(async () => fireEvent.click(next as HTMLElement));
    expect(plate().textContent).toMatch(/KEXP: Drive Time/);
    expect(plate().textContent).toMatch(/(4:00\sPM|16:00) to (6:00\sPM|18:00) · in 20 min/);
    expect(plate().textContent).toContain('With DJ Riz');
    expect(next).toHaveAttribute('aria-current', 'true');
    // It only shows: nothing was asked to play, here or in the house.
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
    expect(audio.log).toEqual([]);
  });

  it('announces politely, and leaves the status role to the toast', () => {
    show();
    expect(document.querySelector('.guide-said')).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('wraps a name before its number, not inside it', () => {
    const { container } = show();
    const name = container.querySelector('[data-slot-row="13"] .guide-tune > span');
    expect(name?.innerHTML).toBe('104.5 Dave FM');
  });
});

describe('the box', () => {
  const tap = async (block: HTMLElement | undefined) =>
    act(async () => fireEvent.click(block as HTMLElement));

  const told = () =>
    sampleWith((guide) => {
      const row = guide.stations[2];
      if (!row) return;
      row.shows = [
        {
          start: mins(-40),
          end: mins(100),
          title: 'The Afternoon Show',
          host: 'Larry Mizell',
          about: 'New releases beside old favourites.',
        },
        { start: mins(100), end: mins(160), title: 'Drive Time', host: 'DJ Riz' },
      ];
    });

  it("says who is on, when, how long is left and the station's own words", async () => {
    const { container } = show(told());
    await tap(blocks(container, 3)[0]);
    expect(plate().textContent).toContain('KEXP: The Afternoon Show');
    expect(plate().textContent).toContain('1 hr 40 min left');
    expect(plate().textContent).toContain('With Larry Mizell');
    expect(plate().textContent).toContain('New releases beside old favourites.');
  });

  it('reads the box out once, and not again as the time left ticks', async () => {
    vi.useFakeTimers();
    let time = NOW;
    const s = createSampleStore({ set: told(), clock: () => time });
    const view = render(
      <OnAirProvider store={s.store}>
        <Guide />
      </OnAirProvider>,
    );
    await tap(blocks(view.container, 3)[0]);
    const said = () => document.querySelector('.guide-said')?.textContent;
    const first = said();
    expect(first).toMatch(/^KEXP: The Afternoon Show\. .*With Larry Mizell\. New releases/);
    expect(first).not.toContain('left');
    time += 120;
    await act(() => vi.advanceTimersByTimeAsync(16_000));
    expect(plate().textContent).toContain('1 hr 38 min left');
    expect(said()).toBe(first);
  });

  it('says what follows where the station says nothing about a show', async () => {
    const { container } = show(twoShows());
    await tap(blocks(container, 3)[0]);
    expect(plate().textContent).toContain('20 min left');
    expect(plate().textContent).toContain('Then Drive Time with DJ Riz.');
  });

  it('has a Play key only once a show is tapped, which tunes to its station', async () => {
    const { container, server } = show(told());
    expect(plate().querySelector('button')).toBeNull();
    await tap(blocks(container, 3)[0]);
    const key = within(plate()).getByRole('button', { name: 'Play KEXP 90.3' });
    expect(key.textContent).toBe('Play');
    await tap(key);
    expect(played(server.calls)).toEqual(['POST /api/play/3']);
  });

  it('shows the Play key latched on the station that is playing', async () => {
    const { container } = show();
    await tap(blocks(container, 7)[0]);
    const key = within(plate()).getByRole('button', { name: 'Playing The Current' });
    expect(key).toHaveAttribute('aria-pressed', 'true');
  });
});

describe("a station's name is its key", () => {
  const tap = async (key: HTMLElement) => act(async () => fireEvent.click(key));

  it('tunes to it, with the same action as the deck', async () => {
    const { server } = show();
    await tap(nameKey('KEXP 90.3'));
    expect(played(server.calls)).toEqual(['POST /api/play/3']);
  });

  it('never tunes when the grid was dragged from it', async () => {
    const { container, server } = show();
    const key = nameKey('KEXP 90.3');
    const drag = (to: { clientX: number; clientY: number }) => {
      fireEvent.pointerDown(key, { clientX: 20, clientY: 100 });
      fireEvent.click(key, { detail: 1, ...to });
    };
    await act(async () => drag({ clientX: 20, clientY: 160 }));
    await act(async () => drag({ clientX: 90, clientY: 100 }));
    // The finger stood still and the grid moved under it.
    const grid = container.querySelector('.guide-grid') as HTMLElement;
    await act(async () => {
      fireEvent.pointerDown(key, { clientX: 20, clientY: 100 });
      grid.scrollTop += 40;
      fireEvent.click(key, { detail: 1, clientX: 20, clientY: 100 });
    });
    expect(played(server.calls)).toEqual([]);
    // A finger that barely trembled is a tap.
    await act(async () => drag({ clientX: 23, clientY: 102 }));
    expect(played(server.calls)).toEqual(['POST /api/play/3']);
  });

  it('says why when it cannot play, and asks nothing', async () => {
    const { server, store } = show('no-speakers');
    const key = nameKey('KEXP 90.3');
    expect(key).toHaveAttribute('aria-disabled', 'true');
    await tap(key);
    expect(store.getSnapshot().toast?.message).toBe('The speakers are off or not answering');
    expect(played(server.calls)).toEqual([]);
  });

  it('waits its turn while the house is switching, and says to what', async () => {
    const { server, store } = show('switching');
    const key = nameKey('KEXP 90.3');
    expect(key).not.toHaveAttribute('aria-disabled');
    await tap(key);
    expect(store.getSnapshot().toast?.message).toMatch(/^Switching to /);
    expect(played(server.calls)).toEqual([]);
  });
});

describe('by keyboard', () => {
  it('has one Tab stop, on what is playing, and arrows move between shows', () => {
    const { container } = show(twoShows());
    const stops = () => container.querySelectorAll('.guide-show[tabindex="0"]');
    expect(stops()).toHaveLength(1);
    expect(stops()[0]?.closest('[data-slot-row]')).toHaveAttribute('data-slot-row', '7');
    const [on, next] = blocks(container, 3);
    act(() => on?.focus());
    fireEvent.keyDown(on as HTMLElement, { key: 'ArrowRight' });
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('tabindex', '0');
    expect(stops()).toHaveLength(1);
    fireEvent.keyDown(next as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement?.closest('[data-slot-row]')).toHaveAttribute(
      'data-slot-row',
      '2',
    );
  });

  it('has one Tab stop for the names, on what is playing, and arrows move between them', () => {
    const { container } = show(twoShows());
    const stops = () => container.querySelectorAll('.guide-tune[tabindex="0"]');
    expect(stops()).toHaveLength(1);
    expect(stops()[0]).toHaveAccessibleName('Play The Current');
    const kexp = nameKey('KEXP 90.3');
    act(() => kexp.focus());
    fireEvent.keyDown(kexp, { key: 'ArrowDown' });
    expect(document.activeElement).toHaveAccessibleName('Play WWOZ 90.7');
    expect(stops()).toHaveLength(1);
    // Right goes into the row at what is on, and left from its first show comes back.
    act(() => kexp.focus());
    fireEvent.keyDown(kexp, { key: 'ArrowRight' });
    expect(blocks(container, 3)[0]).toHaveFocus();
    fireEvent.keyDown(blocks(container, 3)[0] as HTMLElement, { key: 'ArrowLeft' });
    expect(kexp).toHaveFocus();
  });
});

describe('a station with no schedule', () => {
  it('has a quiet empty row, not an error', () => {
    const set = sampleWith((guide) => {
      Object.assign(guide.stations[2] ?? {}, { state: 'none', shows: [] });
      Object.assign(guide.stations[3] ?? {}, { state: 'failing', shows: [] });
    });
    const { container } = show(set);
    for (const slot of [3, 4]) {
      const row = container.querySelector(`[data-slot-row="${slot}"]`);
      expect(row?.querySelector('.guide-show')).toBeNull();
      expect(row?.querySelector('.guide-empty')).toBeNull();
      expect(row?.querySelector('.guide-tune')).toHaveAccessibleName(
        `Play ${set.guide.stations[slot - 1]?.name}`,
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

describe('a lineup that changes while the guide is open (#257)', () => {
  /** WFMU and KEXP, with a show at the same hours each, in this order from key 2. */
  const swapped = (sample: SampleSet): SampleSet => {
    const other: SampleSet = structuredClone(sample);
    for (const list of [other.now.stations, other.guide.stations]) {
      const [a, b] = [list[1], list[2]];
      if (!a || !b) throw new Error('no such rows');
      [a.slot, b.slot] = [b.slot, a.slot];
      (list as unknown[]).splice(1, 2, b, a);
    }
    return other;
  };
  const both = () =>
    sampleWith((guide) => {
      for (const i of [1, 2]) {
        const row = guide.stations[i];
        if (row)
          row.shows = [{ start: mins(-40), end: mins(20), title: `Show on ${row.name}`, host: '' }];
      }
    });

  it('keeps the show that was tapped, not the one now on its key', async () => {
    const s = show(both());
    fireEvent.click(blocks(s.container, 3)[0] as HTMLElement);
    expect(plate()).toHaveTextContent('Show on KEXP 90.3');
    const after = swapped(both());
    s.server.state.now = after.now;
    s.server.state.guide = after.guide;
    await act(() => s.store.getSnapshot().actions.refresh());
    await vi.waitFor(() => expect(blocks(s.container, 2)[0]).toHaveTextContent('KEXP'));
    expect(plate()).toHaveTextContent('Show on KEXP 90.3');
  });

  it('plays nothing from a row that is another station on the page', async () => {
    const s = show(both());
    s.server.state.guide = swapped(both()).guide; // and the page's own lineup is still the old one
    await act(() => s.store.getSnapshot().actions.loadGuide());
    expect(nameKey('KEXP 90.3')).toHaveAttribute('aria-disabled', 'true'); // and it looks it
    fireEvent.click(nameKey('KEXP 90.3'));
    expect(played(s.server.calls)).toEqual([]);
    expect(nameKey('KUTX 98.9')).not.toHaveAttribute('aria-disabled'); // the same on both
  });
});
