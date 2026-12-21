import type { ReactNode } from 'react';

/** One look of a piece: "Playing", "Stopped", "Tuning in"... */
export interface BenchState {
  name: string;
  render: () => ReactNode;
}

/** What a `bench.tsx` file default-exports. The bench finds these files by itself. */
export interface BenchPage {
  title: string;
  states: BenchState[];
}

export function defineBench(page: BenchPage): BenchPage {
  return page;
}
