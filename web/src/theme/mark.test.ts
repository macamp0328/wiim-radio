import { describe, expect, it } from 'vitest';
import { stationMark } from './mark';

describe('the letters that stand in for a logo', () => {
  it('drop the K or W every US call sign starts with', () => {
    expect(['KUTX 98.9', 'KEXP 90.3', 'WYEP 91.3', 'WNCU'].map(stationMark)).toEqual([
      'UTX',
      'EXP',
      'YEP',
      'NCU',
    ]);
    expect(stationMark('KCRW Eclectic24')).toBe('CRW');
  });

  it('are initials for a name in words, and never a frequency', () => {
    expect(stationMark('The Current')).toBe('TC');
    expect(stationMark('104.5 Dave FM')).toBe('DFM');
  });

  it('are never empty and never more than three', () => {
    for (const name of ['', '91.3', 'Radio', 'Fip', 'A Very Long Name Indeed', 'Ràdio 4 Ñ']) {
      expect(stationMark(name).length, name).toBeGreaterThan(0);
      expect(stationMark(name).length, name).toBeLessThanOrEqual(3);
    }
  });
});
