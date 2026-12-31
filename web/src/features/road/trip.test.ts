import { beforeEach, describe, expect, it } from 'vitest';
import type { StationRow } from '../../api';
import { sampleSet } from '../../api';
import { FEEL, MILE } from './feel';
import { howFar, inReach, nearest } from './near';
import { CHAPEL_HILL, type Place, placesOf, spotOf, UNKNOWN_REACH } from './places';
import { COUNTRY, Trip } from './trip';

const stations = sampleSet('house').now.stations as StationRow[];
const places = placesOf(stations);
const place = (short: string) => places.find((s) => s.short === short) as Place;
/** Land everywhere, but for the sea east of a line. */
const flat = (x: number, y: number) => ({ x, y });

/** A trip and its clock: `run` lets that many milliseconds go by, a frame at a time while it asks for frames. */
function ride(at = CHAPEL_HILL, landBy = flat as ConstructorParameters<typeof Trip>[1]) {
  const trip = new Trip(at, landBy);
  trip.places = places;
  trip.room = { wide: 427, high: 550 };
  let now = 1000;
  let frames = 0;
  let next = trip.step(now);
  const run = (ms: number) => {
    const end = now + ms;
    next = trip.step(now);
    while (next !== null) {
      const at = next === 'frame' ? now + 16 : now + next;
      if (at > end) break;
      now = at;
      frames++;
      next = trip.step(now);
    }
    now = end;
    if (next === 'frame') trip.step(now);
  };
  return {
    trip,
    run,
    get now() {
      return now;
    },
    get next() {
      return next;
    },
    drawn() {
      const n = frames;
      frames = 0;
      return n;
    },
  };
}

describe('where the stations stand', () => {
  it('has every station that has a place, and no list of its own', () => {
    const placed = stations.filter((s) => s.look?.lat !== undefined);
    expect(places.map((s) => s.slot)).toEqual(placed.map((s) => s.slot));
    const added = { ...stations[0], slot: 77, name: 'KNEW 88.1', city: 'Omaha' } as StationRow;
    added.look = { ...(added.look as Place['look']), lat: 41.26, lon: -95.93 };
    const omaha = placesOf([...stations, added]).at(-1);
    expect(omaha).toMatchObject({ slot: 77, short: 'KNEW', reach: UNKNOWN_REACH });
  });

  it('leaves out a station with no place, and one that is not in the lower 48', () => {
    const [first] = stations as [StationRow];
    const at = (lat?: number, lon?: number) =>
      ({ ...first, look: { ...first.look, lat, lon } }) as StationRow;
    expect(placesOf([at(), at(21.3, -157.86), at(51.5, 0)])).toEqual([]);
  });

  it('measures in kilometres', () => {
    const [a, b] = [spotOf(40.71, -74.01), spotOf(34.05, -118.24)];
    // New York to Los Angeles, as the crow flies: 2,446 miles.
    expect(Math.hypot(a.x - b.x, a.y - b.y) / MILE).toBeGreaterThan(2400);
    expect(Math.hypot(a.x - b.x, a.y - b.y) / MILE).toBeLessThan(2500);
  });
});

describe('who can be heard', () => {
  it('gives the big key to the smaller of two on one mast, until it is lost', () => {
    const { x, y } = place('WXYC');
    expect(inReach(places, { x, y })[0]?.short).toBe('WXYC');
    const out = { x: x - place('WXYC').reach - 2, y };
    const here = inReach(places, out, place('WXYC').slot).map((s) => s.short);
    expect(here[0]).toBe('WUNC');
    expect(here).not.toContain('WXYC');
  });

  it('gives it to the nearest mast, and does not flicker half way between two', () => {
    const at = (slot: number, x: number): Place => ({
      ...place('WXYC'),
      slot,
      x,
      y: 0,
      reach: 50,
    });
    const two = [at(1, 0), at(2, 40)];
    const first = (x: number, was: number | null) => inReach(two, { x, y: 0 }, was)[0]?.slot;
    expect(first(10, null)).toBe(1);
    expect(first(20.5, 1)).toBe(1);
    expect(first(19.5, 2)).toBe(2);
    expect(first(22, 1)).toBe(2);
  });

  it('has nobody where nobody is, and then says who is nearest and which way', () => {
    const kansas = spotOf(38.5, -98.5);
    expect(inReach(places, kansas)).toEqual([]);
    const next = nearest(places, kansas) as Place;
    expect(howFar(kansas, next)).toMatch(/^\d+ miles (north|south|east|west|-)+$/);
    expect(howFar(place('KEXP'), place('KEXP'))).toBe('right here');
    expect(howFar({ x: place('KEXP').x, y: place('KEXP').y + 16.1 }, place('KEXP'))).toBe('10 mi');
  });
});

describe('down and up', () => {
  let d: ReturnType<typeof ride>;
  beforeEach(() => {
    d = ride();
  });
  const tapOn = (p: { x: number; y: number }) => {
    const at = d.trip.onScreen(p);
    d.trip.touch(1, at.x, at.y, d.now);
    return at;
  };

  it('is still until it is touched', () => {
    expect(d.next).toBeNull();
    expect(d.trip.depth).toBe(0);
    d.run(5000);
    expect(d.drawn()).toBe(0);
  });

  it('dives where the finger touches, and rests there under it', () => {
    const denver = spotOf(39.74, -104.99);
    tapOn(denver);
    d.run(FEEL.dive + 100);
    expect(d.trip.depth).toBe(1);
    expect(d.trip.bike.x).toBeCloseTo(denver.x, 0);
    d.drawn();
    d.run(3000);
    expect(d.trip.depth).toBe(1);
    expect(d.drawn()).toBe(0);
  });

  it('means the city when it touches a face', () => {
    const { x, y } = place('KEXP');
    const at = d.trip.onScreen({ x, y });
    d.trip.touch(1, at.x + 9, at.y + 6, d.now);
    expect(Math.hypot(d.trip.bike.x - x, d.trip.bike.y - y)).toBeLessThan(12);
  });

  it('stays a moment after a tap, counted from when it is down, and comes up by itself', () => {
    tapOn(spotOf(39.74, -104.99));
    d.run(60);
    d.trip.letGo(1, d.now);
    d.run(FEEL.dive + FEEL.linger - 100);
    expect(d.trip.depth).toBe(1);
    d.run(FEEL.rise + 200);
    expect(d.trip.depth).toBe(0);
    d.drawn();
    d.run(3000);
    expect(d.drawn()).toBe(0);
  });

  it('turns round on the way when it is touched again', () => {
    tapOn(CHAPEL_HILL);
    d.run(600);
    d.trip.letGo(1, d.now);
    d.run(FEEL.linger + FEEL.rise / 2);
    const { depth } = d.trip;
    expect(depth).toBeGreaterThan(0.2);
    expect(depth).toBeLessThan(0.8);
    d.trip.touch(2, 200, 200, d.now);
    d.trip.step(d.now + 16);
    expect(Math.abs(d.trip.depth - depth)).toBeLessThan(0.1);
    d.run(600);
    expect(d.trip.depth).toBe(1);
  });

  it('keeps the bike on its place on the screen while it dives', () => {
    tapOn(CHAPEL_HILL);
    d.run(FEEL.dive + 100);
    expect(d.trip.onScreen(d.trip.bike)).toEqual(d.trip.mid);
  });

  it('shows the whole country in any window', () => {
    for (const [wide, high] of [
      [390, 560],
      [561, 295],
      [1440, 900],
      [195, 160],
    ] as const) {
      d.trip.room = { wide, high };
      const v = d.trip.view();
      expect(COUNTRY.wide * v.z).toBeLessThanOrEqual(wide);
      expect(COUNTRY.high * v.z).toBeLessThanOrEqual(high);
      expect(d.trip.nearZ).toBeGreaterThan(1.1);
    }
  });
});

describe('riding', () => {
  /** Down at Chapel Hill with a finger on the glass. */
  const down = (landBy?: ConstructorParameters<typeof Trip>[1]) => {
    const d = ride(CHAPEL_HILL, landBy);
    const at = d.trip.onScreen(CHAPEL_HILL);
    d.trip.touch(1, at.x, at.y, d.now);
    d.run(700);
    const lean = (dx: number, dy: number) => d.trip.move(1, at.x + dx, at.y + dy);
    return { ...d, d, lean };
  };

  it('goes where the finger leans, faster the further, and not for a tremble', () => {
    const go = (dx: number) => {
      const { d, lean, trip } = down();
      const from = trip.bike.x;
      lean(dx, 0);
      d.run(1000);
      return trip.bike.x - from;
    };
    expect(go(6)).toBe(0);
    const [slow, fast, back] = [go(40), go(120), go(-120)];
    expect(slow).toBeGreaterThan(5);
    expect(fast).toBeGreaterThan(slow * 2);
    expect(back).toBeCloseTo(-fast, 3);
  });

  it('looks the way it goes, and pedals only while it goes', () => {
    const { d, lean, trip } = down();
    expect(trip.bike.face).toBe(1);
    lean(-120, 0);
    d.run(500);
    expect(trip.bike.face).toBe(-1);
    const { pedal } = trip.bike;
    expect(pedal).toBeGreaterThan(0);
    // Straight up it keeps the side it has.
    lean(-120, -4000);
    d.run(700);
    expect(trip.bike.face).toBe(-1);
    trip.letGo(1, d.now);
    d.run(700);
    const at = trip.bike.pedal;
    d.run(500);
    expect(trip.bike.pedal).toBe(at);
  });

  it('coasts a little when it is let go, and then stands', () => {
    const { d, lean, trip } = down();
    lean(120, 0);
    d.run(800);
    trip.letGo(1, d.now);
    const { x } = trip.bike;
    d.run(900);
    const rolled = (trip.bike.x - x) * trip.nearZ;
    expect(rolled).toBeGreaterThan(15);
    expect(rolled).toBeLessThan(80);
    expect(trip.bike.speed).toBe(0);
  });

  it('goes on after two steps in one instant, and keeps no speed from the shore', () => {
    const { d, lean, trip } = down();
    lean(120, 0);
    d.run(800);
    trip.step(d.now);
    trip.step(d.now);
    expect(trip.bike.speed).toBeGreaterThan(0.9);
    const shore = trip.bike.x + 1;
    trip.setLand((x, y) => (x <= shore ? { x, y } : null));
    d.run(300);
    expect(trip.bike).toMatchObject({ vx: 0, vy: 0, speed: 0 });
  });

  it('turns along the coast instead of going out to sea', () => {
    const sea = CHAPEL_HILL.x + 60;
    const { d, lean, trip } = down((x, y) => (x < sea ? { x, y } : null));
    lean(90, 90);
    d.run(2500);
    expect(trip.bike.x).toBeLessThan(sea);
    expect(trip.bike.y - CHAPEL_HILL.y).toBeGreaterThan(100);
  });

  it('is not left at sea when better land comes', () => {
    const { trip } = down();
    trip.setLand((_x, y, most) => (most > 1000 ? { x: 5, y } : null));
    expect(trip.bike.x).toBe(5);
  });

  it('says where a tap was, but not where a lean ended', () => {
    const { d, lean, trip } = down();
    lean(60, 0);
    d.run(100);
    expect(trip.letGo(1, d.now)).toBeNull();
    d.run(100);
    trip.touch(2, 30, 40, d.now);
    d.run(80);
    expect(trip.letGo(2, d.now)).toEqual({ x: 30, y: 40 });
  });

  it('listens to one finger', () => {
    const { d, trip } = down();
    trip.touch(2, 10, 10, d.now);
    trip.move(2, 300, 300);
    d.run(500);
    expect(trip.letGo(2, d.now)).toBeNull();
    expect(trip.bike.speed).toBe(0);
  });

  it('rides with the arrow keys, two at once too, and comes up after them', () => {
    const d = ride();
    d.trip.press('ArrowRight', d.now);
    d.trip.press('ArrowUp', d.now);
    d.run(1500);
    expect(d.trip.bike.x).toBeGreaterThan(CHAPEL_HILL.x + 20);
    expect(d.trip.bike.y).toBeLessThan(CHAPEL_HILL.y - 20);
    d.trip.release('ArrowRight', d.now);
    d.trip.release('ArrowUp', d.now);
    d.run(FEEL.linger + FEEL.rise + 900);
    expect(d.trip.depth).toBe(0);
  });

  it('comes up when it is told to, once', () => {
    const { d, trip } = down();
    expect(trip.rise(d.now)).toBe(true);
    expect(trip.rise(d.now)).toBe(false);
    d.run(FEEL.rise + 50);
    expect(trip.depth).toBe(0);
    expect(trip.rise(d.now)).toBe(false);
  });

  it('rides to a station by itself, and a touch takes the wheel back', () => {
    const d = ride();
    d.trip.rideTo(place('WYEP'), d.now);
    d.run(6500);
    expect(d.trip.here[0]?.short).toBe('WYEP');
    d.trip.rideTo(place('KEXP'), d.now);
    d.run(1000);
    d.trip.touch(1, 200, 200, d.now);
    d.run(900);
    const { x } = d.trip.bike;
    d.run(1000);
    expect(d.trip.bike.x).toBe(x);
  });

  it('jumps the bay when it rides itself up against the sea', () => {
    const { x } = CHAPEL_HILL;
    const wall = (px: number, y: number) => (px < x + 30 || px > x + 300 ? { x: px, y } : null);
    const d = ride(CHAPEL_HILL, wall);
    d.trip.rideTo({ ...place('WYEP'), x: x + 500, y: CHAPEL_HILL.y }, d.now);
    d.run(3000);
    expect(d.trip.bike.x).toBeGreaterThan(x + 490);
  });
});

describe('with less motion wanted', () => {
  it('is down and up at once, does not coast and does not jump', () => {
    const d = ride();
    d.trip.still = true;
    d.trip.touch(1, 100, 200, d.now);
    d.trip.step(d.now + 1);
    expect(d.trip.depth).toBe(1);
    expect(d.trip.hop).toBeNull();
    d.trip.move(1, 200, 200);
    d.run(500);
    expect(d.trip.bike.pedal).toBe(0);
    d.trip.letGo(1, d.now);
    d.trip.step(d.now + 1);
    const { x } = d.trip.bike;
    d.run(300);
    expect(d.trip.bike.x).toBe(x);
    d.run(FEEL.linger);
    expect(d.trip.depth).toBe(0);
    d.trip.rideTo(place('KEXP'), d.now);
    d.run(20);
    expect(d.trip.here[0]?.short).toBe('KEXP');
  });
});
