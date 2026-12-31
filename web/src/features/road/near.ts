// Who can be heard from where the car is, and who gets the big key.
import { MILE } from './feel';
import type { Place, Spot } from './places';

export const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Two stations this close together (km) are on one mast. */
const ONE_MAST = 3;
/** How much nearer (km) another has to be before it takes the big key. */
const CLEARLY = 2;

/**
 * Everyone whose signal reaches the car, whoever gets the big key first. The nearest mast wins; of two on
 * one mast, the smaller station, which you will lose first. `was` had it last and keeps it until another
 * is clearly nearer, so that the key does not flicker half way between two.
 */
export function inReach(places: readonly Place[], car: Spot, was: number | null = null): Place[] {
  const here = places
    .filter((s) => far(s, car) <= s.reach)
    .sort((a, b) =>
      Math.abs(far(a, car) - far(b, car)) < ONE_MAST
        ? a.reach - b.reach
        : far(a, car) - far(b, car),
    );
  const held = here.findIndex((s) => s.slot === was);
  const [first, mine] = [here[0], here[held]];
  if (!first || !mine || held === 0) return here;
  const lead = far(mine, car) - far(first, car);
  const oneMast = far(first, mine) < 0.01;
  if (oneMast || lead >= CLEARLY) return here;
  here.splice(held, 1);
  return [mine, ...here];
}

export const nearest = (places: readonly Place[], car: Spot): Place | null =>
  places.reduce<Place | null>((a, b) => (a && far(a, car) <= far(b, car) ? a : b), null);

const WINDS = [
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
] as const;

/** How far, and which way: "48 miles north". Once you hear it only how far, for the key has little room. */
export function howFar(car: Spot, place: Place): string {
  const miles = Math.round(far(car, place) / MILE);
  if (far(car, place) <= place.reach) return miles < 1 ? 'right here' : `${miles} mi`;
  const turn = Math.round(Math.atan2(place.y - car.y, place.x - car.x) / (Math.PI / 4));
  return `${miles} mile${miles === 1 ? '' : 's'} ${WINDS[(turn + 8) % 8]}`;
}
