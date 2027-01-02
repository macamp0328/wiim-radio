// How the bike feels. Miles tried these numbers on 30 Dec 2026 and liked them (docs/design/decisions.md,
// section 23), so change one only with his thumb on it.
export const FEEL = {
  /** Miles across a phone's screen, close up. */
  across: 125,
  /** Pixels a second at full lean, on a phone 427 px wide. */
  top: 330,
  /** Pixels of pull for full speed. */
  lean: 90,
  /** Pixels a finger may tremble before the bike goes. */
  rest: 9,
  /** Seconds the bike takes to answer. */
  weight: 0.11,
  /** Seconds a let-go bike takes to stop. */
  brake: 0.14,
  /** Milliseconds down to the road. */
  dive: 420,
  /** Milliseconds back up. */
  rise: 900,
  /** Milliseconds it stays down once the finger has gone and the bike stands. */
  linger: 750,
  /** Milliseconds for the bike to jump a bay, when it rides by itself. */
  hop: 300,
  /** Miles out to sea before the bike turns along the coast. */
  offshore: 25,
  /** Times a station's reach at which its face starts to rise. */
  wake: 1.5,
  /** A touch shorter than this that did not lean is a tap. */
  tap: 260,
} as const;

export const MILE = 1.609344;
