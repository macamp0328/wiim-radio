// Kept in a file of its own so the page's main bundle can show a sample number without carrying
// the recorded sample sets.
/**
 * SAMPLE DATA, NOT REAL. How many people "listen" to a station, made up from its slot so every
 * station keeps the same number from one look to the next. The store holds it, marked
 * `listenersAreSample`, when the server sends no count (the Mac, and a station nobody is on). Nothing
 * draws it: only the public site has real numbers (#98).
 */
export function sampleListeners(slot: number): number {
  return ((slot * 5 + 2) % 11) + 1;
}
