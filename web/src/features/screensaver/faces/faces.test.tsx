import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type StationRow, sampleSet } from '../../../api';
import { christmas } from '../../map/samples';
import { HEADS, headFor } from './heads';
import { StationFace } from './StationFace';

const lineup = () => sampleSet('house').now.stations;
const stranger = (of: StationRow, name: string): StationRow => ({ ...of, name });

describe('the faces', () => {
  it('has a drawing of its own for each station somebody drew', () => {
    // The rest are the radio creature. A station off the air keeps its drawing, so HEADS may hold more.
    const ids = lineup().map((st) => headFor(st).id);
    const drawn = ids.filter((id) => id !== 'creature');
    expect(drawn.length).toBeGreaterThan(0);
    expect(new Set(drawn).size).toBe(drawn.length);
    expect(new Set(HEADS.map((h) => h.head.id)).size).toBe(HEADS.length);
    // another station of KCRW's, not the one that was drawn
    const [first] = lineup() as [StationRow];
    expect(headFor(stranger(first, 'KCRW Eclectic24')).id).toBe('sun');
    expect(headFor(stranger(first, 'KCRW FM')).id).toBe('creature');
  });

  it('has drawn each of the eight that joined on 23 Dec 2026 (#302)', () => {
    const eight = ['WFMU', 'WFMT', 'WXYC', 'WKCR', 'KXLU', 'WMSE', 'KALX', 'WNXP'];
    const found = eight.map((call) => lineup().find((st) => st.name.startsWith(call)));
    const ids = found.map((st) => headFor(st as StationRow).id);
    expect(ids).not.toContain('creature');
    expect(new Set(ids).size).toBe(eight.length);
  });

  it('drops the needle for The Drop, only while it sings', () => {
    // it joined after the sample was recorded
    const [first] = lineup() as [StationRow];
    const drop = stranger(first, 'The Drop 104.7');
    expect(headFor(drop).id).toBe('record');
    const { container, rerender } = render(<StationFace station={drop} singing={false} still />);
    const arm = container.querySelector('.face-arm');
    expect(arm?.closest('[data-sing]')).toBeNull();
    rerender(<StationFace station={drop} singing still={false} />);
    // the same arm, not a new one, or it would not be seen to drop
    expect(container.querySelector('.face-arm')).toBe(arm);
    expect(arm?.closest('[data-sing]')).not.toBeNull();
  });

  it('follows the station and not the slot', () => {
    const [first, second] = lineup() as [StationRow, StationRow];
    const moved: StationRow = { ...second, slot: first.slot };
    expect(headFor(moved).id).toBe(headFor(second).id);
    expect(headFor(stranger(first, 'KDVS')).id).toBe('creature');
  });

  it('gives each station nobody drew a creature of its own, even with no look', () => {
    const [first] = lineup() as [StationRow];
    const shape = (st: StationRow) => {
      const { container } = render(<StationFace station={st} singing={false} still={false} />);
      return container.querySelector('svg')?.innerHTML.replace(/url\(#[^)]*\)|id="[^"]*"/g, '');
    };
    const one = stranger(first, 'KDVS');
    const other = { ...one, look: { ...(one.look as NonNullable<StationRow['look']>), lon: -87 } };
    expect(shape(one)).not.toBe(shape(other));
    expect(shape({ ...one, look: null })).toContain('face-line');
  });

  it('moves only while it sings, and the one that talks does not dance', () => {
    const body = (name: string, singing: boolean) => {
      const st = lineup().find((s) => s.name === name) as StationRow;
      const { container } = render(<StationFace station={st} singing={singing} still={false} />);
      return container.querySelector<HTMLElement>('.face-body') as HTMLElement;
    };
    expect(body('KUTX 98.9', false).dataset.dance).toBeUndefined();
    expect(body('KUTX 98.9', true).dataset.dance).toBe('breathe');
    expect(body('WUNC 91.5', true).dataset.sing).toBe('true');
    expect(body('WUNC 91.5', true).dataset.dance).toBeUndefined();
  });

  it('puts the hat on the head, inside the body that dances', () => {
    for (const st of christmas().now.stations) {
      const { container, unmount } = render(<StationFace station={st} singing still={false} />);
      expect(container.querySelector('.face-body > .santa-hat'), st.name).not.toBeNull();
      unmount();
    }
  });
});
