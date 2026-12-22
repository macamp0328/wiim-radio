import { describe, expect, it } from 'vitest';
import type { GuideStation, Show } from '../../api';
import {
  cornerDay,
  dayWord,
  describeShow,
  guideSpan,
  moveCursor,
  nowAndNext,
  openAt,
  PX_PER_HOUR,
  placeShow,
  shortClock,
  showCard,
  span,
  timeLeft,
  xOf,
} from './scale';

/** A time on 21 Dec 2026 by this machine's own clock, so the tests hold in any zone. */
const at = (hours: number, minutes = 0, day = 21) =>
  new Date(2026, 11, day, hours, minutes).getTime() / 1000;

const NOW = at(15, 40);

describe('the span and the scale', () => {
  it('runs from the hour before now to the end of tomorrow', () => {
    expect(guideSpan(NOW)).toEqual([at(14), at(0, 0, 23)]);
  });

  it('puts a show where its hours are', () => {
    const [from, to] = guideSpan(NOW);
    const show = { start: at(15), end: at(17, 30), title: 'Drive Time' };
    expect(placeShow(show, from, to)).toEqual({ left: PX_PER_HOUR, width: 2.5 * PX_PER_HOUR });
  });

  it('cuts a show at both ends of the span, and leaves out one outside it', () => {
    const [from, to] = guideSpan(NOW);
    expect(placeShow({ start: at(9), end: at(15), title: 'Morning' }, from, to)).toEqual({
      left: 0,
      width: PX_PER_HOUR,
    });
    expect(placeShow({ start: to - 3600, end: to + 3600, title: 'Late' }, from, to)).toEqual({
      left: xOf(to, from) - PX_PER_HOUR,
      width: PX_PER_HOUR,
    });
    expect(placeShow({ start: at(9), end: at(14), title: 'Over' }, from, to)).toBeNull();
    expect(placeShow({ start: to, end: to + 3600, title: 'Later' }, from, to)).toBeNull();
  });
});

describe('a show the edge of the grid cuts', () => {
  const [from, to] = guideSpan(NOW);

  it('is left out when what remains is too narrow to tap', () => {
    expect(placeShow({ start: at(12), end: at(14, 10), title: 'Just over' }, from, to)).toBeNull();
    expect(placeShow({ start: to - 600, end: to + 3600, title: 'Barely' }, from, to)).toBeNull();
  });

  it('is kept when a finger can still hit what remains', () => {
    const tail = placeShow({ start: at(12), end: at(14, 30), title: 'Half an hour' }, from, to);
    expect(tail).toEqual({ left: 0, width: PX_PER_HOUR / 2 });
  });

  it('is not the same as a short show, which is drawn at its own length', () => {
    const news = placeShow({ start: at(16), end: at(16, 5), title: 'News' }, from, to);
    expect(news?.width).toBeCloseTo(PX_PER_HOUR / 12, 0);
  });
});

describe('now', () => {
  it('opens at the start of the hour, with the now line in view', () => {
    const [from] = guideSpan(NOW);
    expect(openAt(NOW, from)).toBe(xOf(at(15), from));
    expect(xOf(NOW, from) - openAt(NOW, from)).toBeCloseTo((40 / 60) * PX_PER_HOUR, 0);
  });

  it('keeps the line clear of the names when the hour has only begun', () => {
    const [from] = guideSpan(at(15));
    expect(xOf(at(15), from) - openAt(at(15), from)).toBe(8);
  });

  it('gives the corner a time with no AM or PM', () => {
    expect(shortClock(NOW)).toMatch(/^(3|15):40$/);
  });

  it('names the day at the left edge only when it is not today', () => {
    expect(dayWord(at(23, 0), NOW)).toBe('');
    expect(dayWord(at(0, 0, 22), NOW)).toBe('Tomorrow');
    expect(dayWord(at(23, 0, 20), NOW)).toBe('Yesterday');
  });
});

describe('the corner', () => {
  const VIEW = 240; // the hours a phone shows: a little over two

  it('has the time while the now line is in view, just after midnight too', () => {
    const midnight = at(0, 3, 22);
    // The grid opens with its left edge a few minutes before midnight.
    expect(dayWord(at(23, 59), midnight)).toBe('Yesterday');
    expect(cornerDay(at(23, 59), midnight, VIEW)).toBe('');
    expect(cornerDay(at(23, 0), midnight, VIEW)).toBe('');
  });

  it('names the day when now is out of view and the edge is in another one', () => {
    expect(cornerDay(at(1, 0, 22), NOW, VIEW)).toBe('Tomorrow');
    expect(cornerDay(at(20), NOW, VIEW)).toBe('');
    expect(cornerDay(at(21), at(0, 30, 22), VIEW)).toBe('Yesterday');
  });
});

describe('what a show says', () => {
  const when = (s: Partial<Show>) =>
    describeShow('KEXP', { start: at(15), end: at(18), title: 'Drive Time', ...s }, NOW);

  it('says what it is and when', () => {
    const [head, text] = when({ host: 'DJ Riz' });
    expect(head).toBe('KEXP: Drive Time with DJ Riz');
    expect(text).toMatch(/^(3:00\sPM|15:00) to (6:00\sPM|18:00)$/);
  });

  it('says a guess is a guess, an end it was not given, and a station that is one programme', () => {
    expect(when({ usual: true })[1]).toContain('Usually. KEXP has not published this yet');
    expect(when({ open: true })[1]).toMatch(/to an end the station has not given$/);
    expect(when({ always: true })[1]).toBe('One programme around the clock.');
  });
});

describe('now and next, in words', () => {
  const row = (shows: Show[], state = 'ok'): GuideStation => ({
    slot: 2,
    name: 'KEXP',
    state,
    scraped: false,
    shows,
  });

  it('says what is on, until when, and what follows', () => {
    const said = nowAndNext(
      row([
        { start: at(15), end: at(16), title: 'Afternoon', host: 'Larry' },
        { start: at(16), end: at(18), title: 'Drive Time' },
      ]),
      NOW,
    );
    expect(said).toMatch(
      /^Now Afternoon with Larry, until (4:00\sPM|16:00); next at (4:00\sPM|16:00), Drive Time$/,
    );
  });

  it('says it is being read, and nothing for a station with no guide', () => {
    expect(nowAndNext(row([], 'waiting'), NOW)).toBe('Reading the schedule');
    expect(nowAndNext(row([], 'none'), NOW)).toBe('');
    expect(nowAndNext(row([], 'failing'), NOW)).toBe('');
  });
});

describe('the arrow keys', () => {
  const show = (from: number, to: number): Show => ({ start: from, end: to, title: 'x' });
  const rows: Show[][] = [
    [show(at(14), at(16)), show(at(16), at(18))],
    [],
    [show(at(14), at(15)), show(at(15), at(17)), show(at(17), at(20))],
  ];
  const edge = at(15);

  it('walks along a row and stops at its ends', () => {
    expect(moveCursor(rows, 2, 0, 'ArrowRight', edge)).toEqual([2, 1]);
    expect(moveCursor(rows, 2, 0, 'ArrowLeft', edge)).toBeNull();
    expect(moveCursor(rows, 2, 0, 'End', edge)).toEqual([2, 2]);
    expect(moveCursor(rows, 2, 2, 'Home', edge)).toEqual([2, 0]);
  });

  it('goes down to what is on at the moment in view, past a row with nothing', () => {
    expect(moveCursor(rows, 0, 0, 'ArrowDown', edge)).toEqual([2, 1]);
    expect(moveCursor(rows, 2, 2, 'ArrowUp', edge)).toEqual([0, 1]);
    expect(moveCursor(rows, 0, 0, 'ArrowUp', edge)).toBeNull();
    expect(moveCursor(rows, 2, 0, 'ArrowDown', edge)).toBeNull();
  });
});

describe('the box about a show', () => {
  const row = (shows: Show[]): GuideStation => ({
    slot: 2,
    name: 'KEXP 90.3',
    state: 'ok',
    scraped: false,
    shows,
  });
  const card = (show: Show, ...after: Show[]) => showCard(row([show, ...after]), show, NOW);

  it('counts what is left in hours and minutes, and never says nothing is', () => {
    expect([span(1), span(2400), span(7200), span(7260)]).toEqual([
      '1 min',
      '40 min',
      '2 hr',
      '2 hr 1 min',
    ]);
  });

  it('says how long is left, how long until, or that it is over', () => {
    expect(timeLeft({ start: at(15), end: at(17), title: 'A' }, NOW)).toBe('1 hr 20 min left');
    expect(timeLeft({ start: at(16), end: at(17), title: 'A' }, NOW)).toBe('in 20 min');
    expect(timeLeft({ start: at(14), end: at(15), title: 'A' }, NOW)).toBe('finished');
    expect(timeLeft({ start: at(9, 0, 22), end: at(10, 0, 22), title: 'A' }, NOW)).toBe('');
    expect(timeLeft({ start: at(15), end: at(17), title: 'A', open: true }, NOW)).toBe('');
  });

  it('names no day for an end just past midnight', () => {
    const late = card({ start: at(23), end: at(1, 0, 22), title: 'Late' });
    expect(late.hours).toMatch(/to (1:00\sAM|01:00)$/);
  });

  it("gives the station's words, and else what follows straight after", () => {
    const next = { start: at(17), end: at(18), title: 'Next one', host: 'DJ Riz' };
    const on = { start: at(15), end: at(17), title: 'Now', host: 'Sean' };
    expect(card(on, next)).toMatchObject({
      head: 'KEXP: Now',
      host: 'With Sean',
      more: 'Then Next one with DJ Riz.',
    });
    expect(card({ ...on, about: 'About it.' }, next).more).toBe('About it.');
    expect(card(on, { ...next, start: at(20), end: at(21) }).more).toBe('');
    expect(card({ ...on, title: 'Sean on air' }).host).toBe('');
  });

  it('says why a show is a guess, and that a whole-day programme is one', () => {
    expect(card({ start: at(16), end: at(17), title: 'Maybe', usual: true }).more).toMatch(
      /^Usually\. KEXP 90\.3 has not published this yet/,
    );
    const always = card({ start: at(0), end: at(0, 0, 23), title: 'Eclectic', always: true });
    expect([always.hours, always.left, always.more]).toEqual([
      'One programme around the clock',
      '',
      '',
    ]);
  });
});
