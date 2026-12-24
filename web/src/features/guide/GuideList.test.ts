import { describe, expect, it } from 'vitest';
import type { GuideStation } from '../../api';
import { blocksOf, listFrom } from './GuideList';

const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute).getTime() / 1000;
const NOW = at(16, 40);
const FROM = at(16, 30);
const TO = at(19, 30);
const row = (shows: GuideStation['shows'], more: Partial<GuideStation> = {}): GuideStation => ({
  slot: 1,
  name: 'KEXP 90.3',
  state: 'ok',
  scraped: false,
  shows,
  ...more,
});
const blocks = (shows: GuideStation['shows'], more?: Partial<GuideStation>) =>
  blocksOf(row(shows, more), undefined, NOW, FROM, TO, 330);
const on = { title: 'The Afternoon Show', start: at(13), end: at(18) };

describe("the column's three hours", () => {
  it('start on a half hour with now always a little way in', () => {
    expect(listFrom(at(16, 40))).toBe(at(16, 30));
    expect(listFrom(at(16, 39))).toBe(at(16));
    expect(listFrom(at(17, 9))).toBe(at(16, 30));
    expect(listFrom(at(0, 5))).toBe(at(0) - 1800);
  });

  it('draw each show as long as it is, open where it runs past an edge', () => {
    const [first, next] = blocks([on, { title: 'Drive Time', start: at(18), end: at(21) }]);
    expect(first).toMatchObject({ left: 0, width: 0.5, before: true, after: false, live: true });
    expect(next).toMatchObject({ left: 0.5, width: 0.5, before: false, after: true, live: false });
  });

  it('leave out what is not in them, and a stub at an edge, but never the show on now', () => {
    const shows = [
      { title: 'Over', start: at(14), end: at(16, 35) },
      { title: 'On now', start: at(16, 35), end: at(16, 42) },
      { title: 'Just begins', start: at(19, 10), end: at(21) },
      { title: 'Tonight', start: at(21), end: at(22) },
    ];
    expect(blocks(shows).map((b) => b.show.title)).toEqual(['On now']);
  });

  it('say on a press when a show is on, who has it and what is next', () => {
    const next = { title: 'Drive Time', start: at(18), end: at(21) };
    const card = blocks([{ ...on, host: 'Larry Mizell, Jr.', usual: true }, next])[0]?.card ?? [];
    expect(card[0]).toBe('Usually The Afternoon Show');
    expect(card[1]).toMatch(/ to .* left$/);
    expect(card[2]).toBe('With Larry Mizell, Jr.');
    expect(card.at(-1)).toMatch(/Drive Time$/);
  });

  it('say so where there is no schedule, while one is read, and where the next show is later', () => {
    expect(blocks([], { state: 'none' })).toMatchObject([
      { show: { title: 'No programme guide' }, bare: '', left: 0, width: 1 },
    ]);
    expect(blocks([], { state: 'waiting' })).toMatchObject([
      { show: { title: 'Reading the schedule' }, card: [] },
    ]);
    expect(blocks([{ title: 'Tonight', start: at(21), end: at(22) }])).toMatchObject([
      { show: { title: 'Nothing listed now' }, bare: 'then Tonight at 9:00' },
    ]);
  });
});
