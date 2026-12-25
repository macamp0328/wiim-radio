// Finds room for things that must not lie on each other, by shaking them ever more gently and keeping
// what is better (simulated annealing). Its dice are its own, so the same things always settle the same way.
import type { Point } from './geo';

export interface Task {
  /** How many things there are. */
  count: number;
  /** Where thing `i` starts; `dice` gives a number from 0 to 1. */
  start: (i: number, dice: () => number) => Point;
  /** What is wrong with thing `i` being there, by itself. */
  own: (i: number, at: Point) => number;
  /** What is wrong between two things. */
  pair: (i: number, at: Point, j: number, other: Point) => number;
  /** How far one shake may move a thing at first. */
  reach: number;
  /** Tries, from which the best is kept, and shakes in each for one thing. */
  runs?: number;
  shakes?: number;
}

export function settle(task: Task): { at: Point[]; cost: number } {
  const { count, start, own, pair, reach, runs = 4, shakes = 900 } = task;
  let seed = 7;
  const dice = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  let best: Point[] = [];
  let least = Number.POSITIVE_INFINITY;
  for (let run = 0; run < runs; run++) {
    const at = Array.from({ length: count }, (_, i) => start(i, dice));
    const between = at.map((p, i) => at.map((q, j) => (i === j ? 0 : pair(i, p, j, q))));
    const alone = at.map((p, i) => own(i, p));
    const steps = shakes * count;
    const row = new Array<number>(count).fill(0);
    for (let n = 0; n < steps; n++) {
      const left = 1 - n / steps;
      const heat = 14 * left * left + 0.02;
      const step = reach * (0.06 + left);
      const i = Math.floor(dice() * count);
      const was = at[i] as Point;
      const now = { x: was.x + (dice() - 0.5) * step, y: was.y + (dice() - 0.5) * step };
      const mine = between[i] as number[];
      // Worse than this and it goes back; known beforehand, so that a bad place is given up early.
      const most = -heat * Math.log(dice());
      const self = own(i, now);
      let change = self - (alone[i] as number);
      for (let j = 0; j < count; j++) change -= mine[j] as number;
      let j = 0;
      for (; j < count && change <= most; j++) {
        row[j] = i === j ? 0 : pair(i, now, j, at[j] as Point);
        change += row[j] as number;
      }
      if (change > most) continue;
      at[i] = now;
      alone[i] = self;
      for (j = 0; j < count; j++) {
        mine[j] = row[j] as number;
        (between[j] as number[])[i] = row[j] as number;
      }
    }
    let cost = 0;
    for (let i = 0; i < count; i++) {
      cost += alone[i] as number;
      for (let j = i + 1; j < count; j++) cost += (between[i] as number[])[j] as number;
    }
    if (cost < least) {
      least = cost;
      best = at;
    }
  }
  return { at: best, cost: least };
}
