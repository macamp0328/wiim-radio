import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Look, type Station, type StationRow, sampleSet } from '../../api';
import { paint } from './paint';
import type { Palette } from './palette';
import { placesOf, UNKNOWN_REACH } from './places';
import { Trip } from './trip';

/** A canvas that only writes down what it is asked to draw. */
function paper() {
  const calls: { what: string; with: unknown[] }[] = [];
  const answers: Record<string, unknown> = {
    measureText: { width: 40 },
    createLinearGradient: { addColorStop: () => {} },
  };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (kept, what: string) =>
      kept[what] ??
      ((...args: unknown[]) => {
        calls.push({ what, with: args });
        return answers[what];
      }),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

beforeEach(() => {
  const nothing = () => {};
  vi.stubGlobal(
    'Path2D',
    class {
      moveTo = nothing;
      lineTo = nothing;
      arc = nothing;
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the picture', () => {
  // The Drop joined after the sample was recorded, and `air.ts` has no figure for its reach.
  const { stations } = sampleSet('hosted').now;
  const [like] = stations as [Station];
  const look = { ...(like.look as Look), lat: 39.74, lon: -104.99 };
  const places = placesOf([
    ...stations,
    { ...like, slot: 18, name: 'The Drop 104.7', look },
  ] as StationRow[]);
  const drop = places.find((s) => s.slot === 18);

  it.each([0, 1])(
    'has the pool and the face of a station with no known reach, at depth %i',
    (depth) => {
      if (!drop) throw new Error('The Drop is not on the map');
      const trip = new Trip({ x: drop.x + 5, y: drop.y + 5 }, () => null);
      trip.places = places;
      trip.room = { wide: 427, high: 560 };
      trip.depth = depth;
      const face = document.createElement('canvas');
      const { ctx, calls } = paper();
      paint({
        ctx,
        colours: { ink: '#000000', cream: '#ffffff' } as Palette,
        trip,
        land: null,
        dpr: 1,
        now: 0,
        playing: null,
        faceOf: (s) => (s === drop ? { rest: face, sing: face } : undefined),
      });
      expect(drop.reach).toBe(UNKNOWN_REACH);
      const pool = calls.find(
        (c) => c.what === 'arc' && c.with[0] === drop.x && c.with[1] === drop.y,
      );
      expect(pool?.with[2]).toBeGreaterThanOrEqual(UNKNOWN_REACH);
      expect(calls.some((c) => c.what === 'drawImage' && c.with[0] === face)).toBe(true);
    },
  );
});
