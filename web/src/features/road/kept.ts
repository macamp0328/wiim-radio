import type { Spot } from './places';

/** Where a bike stands, and which way it looks. */
export type Bike = Spot & { turn: number };

/** The bike stays where it was left, for as long as the page is open. */
export const left: { bike: Bike | null } = { bike: null };
