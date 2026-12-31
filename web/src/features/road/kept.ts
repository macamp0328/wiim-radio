import type { Spot } from './places';

/** Where a car stands, and which way it looks. */
export type Car = Spot & { turn: number };

/** The car stays where it was left, for as long as the page is open. */
export const left: { car: Car | null } = { car: null };
