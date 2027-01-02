// The roads as something to draw: made once, out of the packed file.
import { type Land, makeLand } from './land';
import { askRoads } from './packed';

let land: Promise<Land> | null = null;

/** Lets the page answer a finger before the next bit of work. */
export const breathe = (): Promise<void> => new Promise((done) => setTimeout(done));

export function theLand(): Promise<Land> {
  land ??= askRoads()
    .then((packed) => makeLand(packed, breathe))
    .catch((why) => {
      land = null;
      throw why;
    });
  return land;
}
