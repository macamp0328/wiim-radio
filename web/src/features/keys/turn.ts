// How far a flick turns the dial, and how it comes to rest (#346). Only sums: dial.ts moves the page.
// The browser's own fling and snap are two movements, one after the other, and stop a station on
// however hard the flick. Here it is one: it leaves at the finger's speed and slows to the station.

/** How long a flick would coast, in ms: its speed times this is how far it goes. */
const COAST_MS = 320;
/** Slower than this, in px a ms, a finger lets go and does not flick. */
const FLICK = 0.2;
/** How sharply it slows down. 2 is a steady brake; more is softer at the end. */
const EASE = 2.6;
/** The room between stations that COAST_MS was tuned for. Further apart, it coasts further. */
const PITCH = 230;

/** Which of these places is the nearest. */
export function nearest(places: readonly number[], at: number): number {
  let best = 0;
  places.forEach((place, i) => {
    if (Math.abs(place - at) < Math.abs((places[best] ?? 0) - at)) best = i;
  });
  return best;
}

/** The station a finger that lets go here, at this speed (px a ms), sends the dial to. */
export function aim(places: readonly number[], at: number, speed: number): number {
  if (Math.abs(speed) < FLICK) return nearest(places, at);
  const pitch = Math.max(PITCH, (places[1] ?? 0) - (places[0] ?? 0));
  const to = nearest(places, at + speed * COAST_MS * (pitch / PITCH));
  // However light, a flick never falls back: it reaches the next one at least.
  if (speed > 0 && (places[to] ?? 0) <= at) {
    const next = places.findIndex((place) => place > at);
    return next < 0 ? places.length - 1 : next;
  }
  if (speed < 0 && (places[to] ?? 0) >= at) {
    return Math.max(
      0,
      places.findLastIndex((place) => place < at),
    );
  }
  return to;
}

export interface Glide {
  /** How long it takes, in ms. */
  length: number;
  /** Where the dial is, so many ms after the finger let go. */
  at: (ms: number) => number;
}

/** From here to there, leaving at the finger's speed as near as may be. */
export function glide(from: number, to: number, speed: number): Glide {
  const far = Math.abs(to - from);
  const toward = Math.max(0, speed * Math.sign(to - from));
  const least = Math.min(260, 120 + far * 2);
  const most = Math.min(1100, 420 + far * 0.6);
  const natural = toward > FLICK ? (EASE * far) / toward : 200 + far;
  const length = far < 0.5 ? 0 : Math.min(most, Math.max(least, natural));
  return {
    length,
    at: (ms) =>
      length === 0 || ms >= length ? to : to - (to - from) * (1 - Math.max(0, ms) / length) ** EASE,
  };
}

/** This near to the needle, as a part of the room between two stations, a station has come to it. */
const THERE = 0.04;

/**
 * Tells of each other station that comes to the needle, or goes by it: at the needle, and not halfway
 * there. Gives its index, or -1.
 */
export function stationsPassing(places: readonly number[], start: number) {
  let last = nearest(places, start);
  let before = start;
  const near = Math.abs((places[1] ?? 0) - (places[0] ?? 0)) * THERE;
  return (at: number): number => {
    const [low, high] = at < before ? [at, before] : [before, at];
    let hit = -1;
    places.forEach((place, i) => {
      if (i === last) return;
      const by = place >= low && place <= high;
      if (!by && Math.abs(place - at) > near) return;
      if (hit < 0 || Math.abs(place - at) < Math.abs((places[hit] ?? 0) - at)) hit = i;
    });
    before = at;
    if (hit >= 0) last = hit;
    return hit;
  };
}
