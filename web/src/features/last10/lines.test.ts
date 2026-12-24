import { expect, it } from 'vitest';
import { type HistoryEntry, songKey } from '../../api';
import { lineOnNow } from './lines';

const entries = ['New', 'Old', 'Older'].map(
  (title) => ({ title, artist: 'Someone' }) as HistoryEntry,
);

it('marks the song on the card, also while its listener has not come to the newest (#273)', () => {
  const on = (title: string) => lineOnNow(entries, songKey(title, 'Someone'));
  expect(on('New')).toBe(0);
  expect(on('Old')).toBe(1);
  expect(on('Older')).toBe(-1); // played earlier, and not the one that is on
  expect(lineOnNow(entries, null)).toBe(-1);
});
