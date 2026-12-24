// Which take comes next, and how loud each is made. No sound is played here.

type Random = () => number;

/** A take's number, never the one that played last. */
export function pick(count: number, last: number, random: Random = Math.random): number {
  if (count < 2) return 0;
  if (last < 0 || last >= count) return Math.floor(random() * count);
  const n = Math.floor(random() * (count - 1));
  return n >= last ? n + 1 : n;
}

/** The loudness every take is brought to, and the highest its peak may go. */
export const LOUDNESS = 0.16;
export const CEILING = 0.9;

/**
 * How much to multiply a take by: its loudest 30 ms brought to LOUDNESS. Over the whole take, a
 * click with a long quiet tail would come out far louder than a thump.
 */
export function levelling(data: Float32Array, rate: number): number {
  const width = Math.max(1, Math.round(rate * 0.03));
  let peak = 0;
  let loudest = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i] as number;
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    if (i >= width) sum -= (data[i - width] as number) ** 2;
    loudest = Math.max(loudest, sum);
  }
  if (!peak) return 1;
  return Math.min(LOUDNESS / Math.sqrt(loudest / width), CEILING / peak);
}
