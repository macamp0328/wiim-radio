/** A knob's value in words, for a screen reader: which end, and how far towards it. */
export function between(value: number, low: string, high: string): string {
  if (value <= 10) return low;
  if (value >= 90) return high;
  if (value >= 40 && value <= 60) return `Halfway from ${low} to ${high}`;
  return value < 50 ? `Nearer ${low}` : `Nearer ${high}`;
}
