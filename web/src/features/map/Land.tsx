// The country itself, as both maps draw it: lakes, coast, state lines, rivers and mountains, all from
// real map data (country.ts). The context is faint, so that the stations stay what is seen first.
import { type ReactNode, useId } from 'react';
import { COAST, INLAND_LAKES, LAKES, PEAKS, RIVERS, STATE_LINES, STATES } from './country';
import './land.css';

const peaks = PEAKS.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
/** Half of every other row: the full number is a crowd on a phone. */
const fewer = peaks.filter(([x, y]) => Math.round(y / 22 - 0.5) % 2 === 0 && x % 50 < 25);
const states = STATES.split(' ').map((s) => {
  const [letters = '', x = 0, y = 0, room = 0] = s.split(',');
  return { letters, x: Number(x), y: Number(y), room: Number(room) };
});

export interface LandProps {
  /** The country on the drawing: its corner, and the drawing's units in one of its own. */
  land: { x: number; y: number; kx: number; ky: number };
  /** The states' letters, where they fit. */
  letters?: boolean;
  /** How thick the land is, for a country seen from the side. */
  thick?: number;
  /** Drawn on the land and cut off at the coast. */
  children?: ReactNode;
}

export function Land({ land: { x, y, kx, ky }, letters = false, thick, children }: LandProps) {
  const clip = useId();
  const place = `translate(${x} ${y}) scale(${kx} ${ky})`;
  const big = kx > 0.55;
  const peak = Math.max(3, kx * 7);
  return (
    <g className="land">
      <defs>
        <clipPath id={clip}>
          <path d={COAST} transform={place} />
        </clipPath>
      </defs>
      {thick ? (
        <path
          className="land-side"
          d={COAST}
          transform={`translate(${x} ${y + thick}) scale(${kx} ${ky})`}
        />
      ) : null}
      <path className="land-lake" d={LAKES} transform={place} />
      <path className="land-top" d={COAST} transform={place} />
      <path className="land-lake" d={INLAND_LAKES} transform={place} />
      <g clipPath={`url(#${clip})`}>
        <path className="land-river" d={RIVERS} transform={place} />
        <path className="land-lines" d={STATE_LINES} transform={place} />
        <path
          className="land-peaks"
          d={(big ? peaks : fewer)
            .map(([px, py]) => {
              const at = { x: x + px * kx, y: y + py * ky };
              return `M${(at.x - peak).toFixed(1)} ${(at.y + peak * 0.6).toFixed(1)}l${peak} ${-peak * 1.3}l${peak} ${peak * 1.3}`;
            })
            .join('')}
        />
        {letters
          ? states
              .filter((s) => s.room * kx > 4)
              .map((s) => (
                <text
                  key={s.letters}
                  className="land-letters"
                  x={x + s.x * kx}
                  y={y + s.y * ky + 3}
                >
                  {s.letters}
                </text>
              ))
          : null}
        {children}
      </g>
    </g>
  );
}
