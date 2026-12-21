// Kept in a file of its own so the page's main bundle can show a sample number without carrying
// the recorded sample sets.
/**
 * SAMPLE DATA, NOT REAL. How many people "listen" to a station, made up from its slot so every
 * station keeps the same number from one look to the next. The real count is issue #98: until it
 * exists the page shows these (Miles chose "show sample numbers", 21 Dec 2026).
 */
export function sampleListeners(slot: number): number {
  return ((slot * 5 + 2) % 11) + 1;
}
