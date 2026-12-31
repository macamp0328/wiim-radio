import type { Spot } from './places';

/** The car stays where it was left, for as long as the page is open. */
export const left: { car: (Spot & { turn: number }) | null } = { car: null };
