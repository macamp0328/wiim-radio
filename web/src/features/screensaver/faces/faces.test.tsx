import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type StationRow, sampleSet } from '../../../api';
import { christmas } from '../../map/samples';
import { HEADS, headFor } from './heads';
import { StationFace } from './StationFace';

const lineup = () => sampleSet('house').now.stations;
const stranger = (of: StationRow, name: string): StationRow => ({ ...of, name });

describe('the faces', () => {
  it('has a drawing for every station in the lineup, each its own', () => {
    const ids = lineup().map((st) => headFor(st).id);
    expect(ids).not.toContain('creature');
    expect(new Set(ids).size).toBe(lineup().length);
    expect(ids).toHaveLength(HEADS.length);
  });

  it('follows the station and not the slot', () => {
    const [first, second] = lineup() as [StationRow, StationRow];
    const moved: StationRow = { ...second, slot: first.slot };
    expect(headFor(moved).id).toBe(headFor(second).id);
    expect(headFor(stranger(first, 'WFMU')).id).toBe('creature');
    // another station of KCRW's, not the one that was drawn
    expect(headFor(stranger(first, 'KCRW FM')).id).toBe('creature');
  });

  it('gives each station nobody drew a creature of its own, even with no look', () => {
    const [first] = lineup() as [StationRow];
    const shape = (st: StationRow) => {
      const { container } = render(<StationFace station={st} singing={false} still={false} />);
      return container.querySelector('svg')?.innerHTML.replace(/url\(#[^)]*\)|id="[^"]*"/g, '');
    };
    const one = stranger(first, 'WFMU');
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
