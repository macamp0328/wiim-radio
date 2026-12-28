import type { Want } from './pick';

/** Where the knobs stand when the screen is first opened: three faces already out, and room to turn. */
export const START: Want = { tea: 70, odd: 80 };

/** A knob stays where it was left, as on a radio: kept for as long as the page is open. */
export const left: { want: Want; talk: boolean } = { want: START, talk: false };

export function resetKnobs(): void {
  left.want = START;
  left.talk = false;
}
