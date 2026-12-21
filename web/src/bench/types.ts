import type { ReactNode } from 'react';

/** How wide a state is drawn: a phone (390 px, the default), the wide layout (1180 px), or the full width. */
export type BenchWidth = 'phone' | 'wide' | 'fit';

/** One look of a piece: "Playing", "Stopped", "Tuning in"... */
export interface BenchState {
  name: string;
  render: () => ReactNode;
  /** Default 'phone'. */
  width?: BenchWidth;
  /**
   * The name of the sample set this state shows its piece against (one of `SAMPLE_SET_NAMES`:
   * "house", "stopped", "padded"...). The bench says it under the state's name and hands it to
   * the page's `provide`, which by default is the data layer's `OnAirSample`.
   */
  sample?: string;
}

/** What a `bench.tsx` file default-exports. The bench finds these files by itself. */
export interface BenchPage {
  title: string;
  states: BenchState[];
  /**
   * Wraps one state's piece in something other than the default sample provider.
   *
   * Without it, the bench uses `provideSample` (./provide.tsx): the data layer's `OnAirSample`, with
   * the state's `sample` (or `house`). So most pages need no `provide` at all, only a `sample` on
   * the states that want one. A state can also wrap itself: `render` returns any node.
   */
  provide?: (children: ReactNode, sample?: string) => ReactNode;
}

export function defineBench(page: BenchPage): BenchPage {
  return page;
}
