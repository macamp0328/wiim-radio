import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Point } from './geo';
import { stringPath } from './strings';
import { useStrings } from './useStrings';

const pin = { x: 10, y: 10 };
const NONE = null;

function Drawing({ roof }: { roof: Point }) {
  const ties = new Map([['1', [pin, roof] as const]]);
  const stage = useStrings({ ties, onAir: NONE, top: 0, height: 222 });
  return (
    <div ref={stage}>
      <svg aria-hidden="true">
        <path data-string="1" d={stringPath(pin, roof)} />
      </svg>
    </div>
  );
}

describe('the strings on a map laid out again', () => {
  it('are tied to the new places, with nothing on air to redraw them', () => {
    const { container, rerender } = render(<Drawing roof={{ x: 100, y: 100 }} />);
    rerender(<Drawing roof={{ x: 200, y: 150 }} />);
    expect(container.querySelector('path')?.getAttribute('d')).toBe('M10 10L200 150');
  });
});
