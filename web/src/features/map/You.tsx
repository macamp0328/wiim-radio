// The listener on both maps: a glowing dot at their own city (#434), in place of a house and words.
// Amber like the page's lamps; while a station plays it takes that station's colour, as if lit by it.
// Off the map it stands on a little island, its city's name under it, since only the direction is true.
import type { CSSProperties } from 'react';
import type { StationRow } from '../../api';
import { stationStyle } from '../../theme';
import type { You as Place } from './atlas';
import './you.css';

/** The longest city name under an island. The line under the map says it whole. */
const ISLAND_LETTERS = 14;
const ISLAND = 'M-24 2L-17 -5L-4 -7L11 -6L23 -1L18 5L2 7L-15 6Z';

function islandName(city: string | undefined): string {
  const name = city || 'Far off';
  if (name.length <= ISLAND_LETTERS) return name;
  return `${name.slice(0, ISLAND_LETTERS - 1).trimEnd()}…`;
}

export interface YouProps {
  you: Place;
  city?: string;
  /** The drawing's size, in the units `you` is in. */
  wide: number;
  height: number;
  /** The station whose sound reaches the listener now. */
  live: StationRow | null;
}

export function You({ you, city, wide, height, live }: YouProps) {
  const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;
  return (
    <span
      className="you"
      data-live={live ? live.slot : undefined}
      data-off={you.off ? 'true' : undefined}
      aria-hidden="true"
      style={
        {
          ...(live ? stationStyle(live.look) : {}),
          left: percent(you.x, wide),
          top: percent(you.y, height),
        } as CSSProperties
      }
    >
      {you.off ? (
        <>
          <svg className="you-island" aria-hidden="true" viewBox="-26 -9 52 18">
            <path d={ISLAND} />
          </svg>
          <span className="you-city">{islandName(city)}</span>
        </>
      ) : null}
      <i className="you-wave" />
      <i className="you-wave" />
      <b className="you-dot" />
    </span>
  );
}
