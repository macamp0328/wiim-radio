// The roads' file: big (366 kB on the way), so it is asked for only when the road trip opens, and made into
// something to draw once. A part of the page that failed to come is asked for again the next time.
import { type Land, makeLand } from './land';

let text: Promise<string> | null = null;
let land: Promise<Land> | null = null;

/** Lets the page answer a finger before the next bit of work. */
export const breathe = (): Promise<void> => new Promise((done) => setTimeout(done));

export function askRoads(): Promise<string> {
  text ??= import('./land.txt?raw').then(
    (file) => file.default,
    (why) => {
      text = null;
      throw why;
    },
  );
  return text;
}

export function theLand(): Promise<Land> {
  land ??= askRoads()
    .then((packed) => makeLand(packed, breathe))
    .catch((why) => {
      land = null;
      throw why;
    });
  return land;
}
