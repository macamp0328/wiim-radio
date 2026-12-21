import { describe, expect, it } from 'vitest';
import { sampleSet } from '../../api';
import { inOutline, MAP_WIDTH, onTheMap, project, toEdge } from './geo';

describe('the projection', () => {
  it('puts cities where the sketch of screen G pins them', () => {
    const seattle = project(47.61, -122.33);
    expect(seattle.x).toBeCloseTo(23, 0);
    expect(seattle.y).toBeCloseTo(21.7, 0);
    const austin = project(30.27, -97.74);
    expect(austin.x).toBeCloseTo(160.8, 0);
    expect(austin.y).toBeCloseTo(146.8, 0);
  });

  it('lands every station of the lineup, and the padding, inside the outline', () => {
    const stations = sampleSet('padded').now.stations;
    expect(stations).toHaveLength(18);
    for (const st of stations) {
      const look = st.look as NonNullable<typeof st.look>;
      expect(inOutline(project(look.lat, look.lon)), st.name).toBe(true);
    }
  });

  it.each([
    ['Chicago', 41.88, -87.63],
    ['Denver', 39.74, -104.99],
    ['Houston', 29.76, -95.37],
    ['Atlanta', 33.75, -84.39],
  ])('lands %s inside the outline', (_, lat, lon) => {
    expect(inOutline(project(lat, lon))).toBe(true);
  });

  it('knows what is off the drawing, the short way round', () => {
    expect(onTheMap(project(51.5, -0.1))).toBe(false);
    expect(project(51.5, -0.1).x).toBeGreaterThan(MAP_WIDTH);
    // Tokyo is west, across the ocean, not the long way east.
    expect(project(35.7, 139.7).x).toBeLessThan(0);
    expect(inOutline(project(21.3, -157.9))).toBe(false);
  });

  it('brings a far point to the edge in its own direction', () => {
    const box = { left: 10, top: 10, right: 110, bottom: 110 };
    expect(toEdge({ x: 50, y: 50 }, box)).toEqual({ x: 50, y: 50 });
    expect(toEdge({ x: 1000, y: 60 }, box)).toEqual({ x: 110, y: 60 });
    expect(toEdge({ x: 60, y: -940 }, box)).toEqual({ x: 60, y: 10 });
    expect(toEdge({ x: -40, y: -40 }, box)).toEqual({ x: 10, y: 10 });
  });
});
