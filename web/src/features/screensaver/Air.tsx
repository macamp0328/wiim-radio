// What is in the air while the cover and the map change places: the light of the hour, stars at night, and
// what the season lets fall. It is there for the one change and then gone, so nothing moves at rest.
import { type CSSProperties, useEffect, useState } from 'react';
import type { Sky } from './sky';

/** Snow, petals, leaves, and in summer dust in the sun or fireflies in the dark. */
export function driftOf({ season, light }: Sky): 'snow' | 'petal' | 'leaf' | 'mote' | 'firefly' {
  if (season === 'winter') return 'snow';
  if (season === 'spring') return 'petal';
  if (season === 'autumn') return 'leaf';
  return light === 'day' || light === 'dawn' ? 'mote' : 'firefly';
}

const DRIFTING = 16;
const STARS = 22;

/** Scattered, and other in every change: `n` of a sequence that never lines up. */
const scatter = (n: number, change: number, step: number) =>
  Math.round(((n * step + change * 0.37 + 0.13) % 1) * 1000) / 1000;

const bits = (count: number, change: number) =>
  Array.from({ length: count }, (_, n) => ({
    key: n,
    style: {
      '--air-x': scatter(n, change, 0.618),
      '--air-y': scatter(n, change, 0.414),
      '--air-late': scatter(n, change, 0.732),
      '--air-size': 0.6 + 0.8 * scatter(n, change, 0.236),
    } as CSSProperties,
  }));

/** Mounted anew for each change (its key), and away again after `ms`. */
export function Air({ sky, change, ms }: { sky: Sky; change: number; ms: number }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  if (over) return null;
  return (
    <div className="saver-air" aria-hidden="true" data-light={sky.light}>
      <i className="saver-glow" />
      {sky.light === 'night'
        ? bits(STARS, change).map((bit) => <i className="saver-star" {...bit} key={bit.key} />)
        : null}
      {bits(DRIFTING, change + 0.5).map((bit) => (
        <i className="saver-bit" data-kind={driftOf(sky)} {...bit} key={bit.key} />
      ))}
    </div>
  );
}
