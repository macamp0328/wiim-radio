import { describe, expect, it } from 'vitest';
import { hrefFor, parseHash, SCREEN_NAMES } from './routes';

describe('hash routes', () => {
  it('reads the deck from an empty or root address', () => {
    expect(parseHash('')).toEqual({ name: 'deck' });
    expect(parseHash('#/')).toEqual({ name: 'deck' });
    expect(parseHash('#')).toEqual({ name: 'deck' });
  });

  it('reads every declared screen', () => {
    for (const name of SCREEN_NAMES) expect(parseHash(`#/${name}`)).toEqual({ name });
  });

  it('reads the optional station slot of Last 10', () => {
    expect(parseHash('#/last10')).toEqual({ name: 'last10' });
    expect(parseHash('#/last10/7')).toEqual({ name: 'last10', slot: '7' });
    expect(parseHash('#/last10/')).toEqual({ name: 'last10' });
  });

  it('reads the bench', () => {
    expect(parseHash('#/bench')).toEqual({ name: 'bench' });
    expect(parseHash('#/bench/all')).toEqual({ name: 'bench', id: 'all' });
  });

  it('sends an address nobody declared to the deck', () => {
    expect(parseHash('#/nowhere')).toEqual({ name: 'deck' });
  });

  it.each(['%', '100%', '%ff', '%E0%A4%A'])('reads a second part cut short (%s) as none', (cut) => {
    expect(parseHash(`#/last10/${cut}`)).toEqual({ name: 'last10' });
    expect(parseHash(`#/bench/${cut}`)).toEqual({ name: 'bench' });
  });

  it('sends an old bookmark to the YouTube Music set-up to Saved songs', () => {
    expect(parseHash('#/youtube')).toEqual({ name: 'saved' });
  });

  it('writes the address back the way it reads it', () => {
    for (const hash of ['#/', '#/more', '#/last10', '#/last10/7', '#/bench', '#/bench/all']) {
      expect(hrefFor(parseHash(hash))).toBe(hash);
    }
  });
});
