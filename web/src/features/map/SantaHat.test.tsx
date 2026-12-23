import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readCss } from '../../theme/readCss';
import { hatLook, SantaHat } from './SantaHat';

const slots = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const drawn = (slot: number) =>
  render(<SantaHat look={hatLook(slot)} x="50%" y="0" width="30px" />).container.innerHTML;

describe('the Santa hat', () => {
  it('is the same hat for a station every time', () => {
    for (const slot of slots(1, 18)) expect(hatLook(slot)).toEqual(hatLook(slot));
  });

  it('gives any 14 slots in a row 14 different hats, by shape and side alone', () => {
    for (const from of [1, 5, 13]) {
      const kinds = slots(from, 14).map((n) => `${hatLook(n).shape} ${hatLook(n).side}`);
      expect(new Set(kinds).size).toBe(14);
    }
  });

  it('draws the 13 stations differently', () => {
    expect(new Set(slots(1, 13).map(drawn)).size).toBe(13);
  });

  it('takes where it sits from its caller, and no taps', () => {
    const { container } = render(
      <SantaHat look={hatLook(1)} x="42%" y="1px" width="29px" tilt={10} />,
    );
    const hat = container.querySelector<HTMLElement>('.santa-hat');
    expect(hat?.style.left).toBe('42%');
    expect(hat?.style.width).toBe('29px');
    expect(hat?.style.rotate).toBe(`${hatLook(1).lean + 10}deg`);
    expect(hat).toHaveAttribute('aria-hidden', 'true');
    expect(readCss()['features/map/SantaHat.css']).toContain('pointer-events: none');
  });
});
