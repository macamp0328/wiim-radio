// The bank behind the listening page for button sounds (#190): which take comes next, how loud each
// is made, and where the takes are in a longer recording. No sound is played here.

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

/**
 * The takes in a recording: up to `most` of its loudest sounds, in the order they come, each as
 * [first sample, one past the last]. A take begins at its sound, so it answers the press at once.
 */
export function cuts(data: Float32Array, rate: number, most = 5): [number, number][] {
  const hop = Math.round(rate / 100);
  const env: number[] = [];
  for (let i = 0; i < data.length; i += hop) {
    let top = 0;
    for (let j = i; j < Math.min(i + hop, data.length); j++) {
      top = Math.max(top, Math.abs(data[j] as number));
    }
    env.push(top);
  }
  const peak = env.reduce((a, b) => Math.max(a, b), 0);
  if (!peak) return [];
  const found: { from: number; to: number; top: number }[] = [];
  let i = 0;
  while (i < env.length) {
    if ((env[i] as number) < peak * 0.12) {
      i++;
      continue;
    }
    let j = i;
    let quiet = 0;
    let top = 0;
    // to the first 80 ms of quiet, or half a second on
    while (j < env.length && quiet < 8 && j - i < 50) {
      const v = env[j] as number;
      top = Math.max(top, v);
      quiet = v < peak * 0.05 ? quiet + 1 : 0;
      j++;
    }
    found.push({ from: i * hop, to: Math.min(data.length, j * hop), top });
    i = j;
  }
  return found
    .sort((a, b) => b.top - a.top)
    .slice(0, most)
    .sort((a, b) => a.from - b.from)
    .map((f) => [f.from, f.to]);
}
