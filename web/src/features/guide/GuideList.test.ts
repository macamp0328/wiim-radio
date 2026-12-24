import { describe, expect, it } from 'vitest';
import type { GuideStation } from '../../api';
import { blockOf } from './GuideList';

const NOW = 1_800_000_000;
const row = (shows: GuideStation['shows'], more: Partial<GuideStation> = {}): GuideStation => ({
  slot: 1,
  name: 'KEXP 90.3',
  state: 'ok',
  scraped: false,
  shows,
  ...more,
});
const on = { title: 'The Midday Show', start: NOW - 900, end: NOW + 2700 };

describe("the column's blocks (#364)", () => {
  it('gives the show, when it ends, what is next and how much has gone', () => {
    const next = { title: 'Drive Time', start: NOW + 2700, end: NOW + 6000 };
    const block = blockOf(row([on, next]), undefined, NOW);
    expect(block.title).toBe('The Midday Show');
    expect(block.sub).toMatch(/^until \d+:\d\d · then Drive Time$/);
    expect(block.gone).toBe(0.25);
  });

  it('leaves no gap where nothing is next', () => {
    expect(blockOf(row([on]), undefined, NOW).sub).toMatch(/^until \d+:\d\d$/);
  });

  it('says a guess from a week before is one', () => {
    const block = blockOf(row([{ ...on, usual: true }]), undefined, NOW);
    expect(block.title).toBe('Usually The Midday Show');
  });

  it('draws no bar for a show with no end', () => {
    expect(blockOf(row([{ ...on, open: true }]), undefined, NOW).gone).toBeNull();
  });

  it('says so where there is no schedule, and while one is read', () => {
    expect(blockOf(row([], { state: 'none' }), undefined, NOW)).toMatchObject({
      title: 'No programme guide',
      bare: true,
    });
    expect(blockOf(row([], { state: 'waiting' }), undefined, NOW).title).toBe(
      'Reading the schedule',
    );
  });
});
