import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  OnAirSample,
} from '../../api';
import { byDay, CHANGES, type Change } from './entries';
import Changes, { ChangesRow } from './index';
import { noteSeen, SEEN_KEY, unseen } from './seen';
import { dayWords, INTRO, LOG, NONE, TITLE, versionLine } from './words';

const change = (date: string, title: string): Change => ({
  date,
  version: 'v1',
  title,
  lines: ['It was so.', 'Now it is not.'],
});
const LIST = [
  change('2026-12-30', 'Newest'),
  change('2026-12-30', 'Same day'),
  change('2026-12-28', 'Older'),
];

const show = (changes?: readonly Change[]) =>
  render(
    <OnAirSample set="hosted">
      <Changes changes={changes} />
    </OnAirSample>,
  );
const row = () => {
  render(
    <OnAirSample set="hosted">
      <ChangesRow />
    </OnAirSample>,
  );
  return screen.getByRole('link', { name: new RegExp(TITLE) });
};

beforeEach(() => window.localStorage.clear());
afterEach(() => window.localStorage.clear());

describe('What changed', () => {
  it('lists each day once, newest first, with what changed on it', async () => {
    show(LIST);
    const days = screen.getAllByRole('region');
    expect(days.map((day) => within(day).getByRole('heading', { level: 3 }).textContent)).toEqual([
      '30 December 2026',
      '28 December 2026',
    ]);
    const titles = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(titles).toEqual(['Newest', 'Same day', 'Older']);
    expect(screen.getAllByText('It was so. Now it is not.')).toHaveLength(3);
    expect(await screen.findByText(/^This is version/)).toBeVisible();
  });

  it('leaves the number of each entry off', async () => {
    const { container } = show();
    await screen.findByText(/^This is version/);
    expect(container.querySelector('.changes-list')?.textContent).not.toMatch(/v\d/);
  });

  it('says which version this is, from the stamp of the build', async () => {
    show();
    expect(await screen.findByText('This is version 243, from 30 December 2026.')).toBeVisible();
  });

  it('says nothing of the version when the build does not, and shows the list all the same', async () => {
    const server = createSampleServer({ set: 'hosted' });
    const asked: string[] = [];
    const store = createStore({
      client: createClient({
        fetch: async (input, init) => {
          asked.push(String(input));
          if (input === '/build.json') return new Response('gone', { status: 404 });
          return server.fetch(input, init);
        },
      }),
      audio: createSampleAudio(),
      poll: false,
    });
    const { container } = render(
      <OnAirProvider store={store}>
        <Changes />
      </OnAirProvider>,
    );
    await vi.waitFor(() => expect(store.getSnapshot().build.error).toBeTruthy());
    expect(asked).toContain('/build.json');
    expect(container.querySelector('.changes-version')).toBeEmptyDOMElement();
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(CHANGES.length);
  });

  it('leads to all of it in a tab of its own, so the radio plays on', async () => {
    show();
    const link = screen.getByRole('link', { name: INTRO.link });
    expect(link).toHaveAttribute('href', LOG);
    expect(link).toHaveAttribute('target', '_blank');
    await screen.findByText(/^This is version/);
  });

  it('says so when there is nothing yet', async () => {
    show([]);
    expect(screen.getByText(NONE)).toBeVisible();
    expect(screen.queryByRole('region')).toBeNull();
    await screen.findByText(/^This is version/);
  });
});

describe('the words', () => {
  it('reads a stamp only when it is whole', () => {
    expect(versionLine({ commit: 'a', version: 'v250', date: '2027-01-02' })).toBe(
      'This is version 250, from 2 January 2027.',
    );
    expect(versionLine(null)).toBe('');
    expect(versionLine({ commit: 'a' })).toBe('');
    expect(versionLine({ commit: 'a', version: 'v250', date: '2 Jan 2027' })).toBe('');
    expect(versionLine({ commit: 'a', version: '<b>', date: '2027-01-02' })).toBe('');
  });

  it('names the same day in every time zone', () => {
    expect(dayWords('2026-12-01')).toBe('1 December 2026');
  });

  it('keeps the introduction under 60 words', () => {
    expect(`${INTRO.before}${INTRO.link}${INTRO.after}`.split(/\s+/).length).toBeLessThan(60);
  });

  it('puts the days of the real list newest first', () => {
    const days = byDay(CHANGES).map((day) => day.date);
    expect(days).toEqual([...new Set(days)].sort().reverse());
  });
});

describe('the dot on its row in More', () => {
  it('is there until the screen has been opened', async () => {
    expect(row()).toHaveAccessibleName(/^Something new\.\s*What changed/);
    cleanup();
    show();
    await act(async () => {});
    expect(window.localStorage.getItem(SEEN_KEY)).toBe(CHANGES[0]?.date);
    cleanup();
    expect(row()).toHaveAccessibleName(/^What changed/);
    expect(document.querySelector('.changes-dot')).toBeNull();
  });

  it('comes back for a newer entry, and never forgets one it has seen', () => {
    noteSeen('2026-12-28');
    expect(unseen('2026-12-28')).toBe(false);
    expect(unseen('2026-12-30')).toBe(true);
    noteSeen('2026-12-01');
    expect(window.localStorage.getItem(SEEN_KEY)).toBe('2026-12-28');
  });

  it('is announced by nothing', () => {
    row();
    expect(document.querySelector('.link-row [aria-live], .link-row [role="status"]')).toBeNull();
  });

  it('is not there where nothing can be kept', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    expect(unseen('2026-12-30')).toBe(false);
    expect(() => noteSeen('2026-12-30')).not.toThrow();
  });
});
