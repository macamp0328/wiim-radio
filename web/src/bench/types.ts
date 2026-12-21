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
   * The name of the sample set this state shows its piece against ("playing", "stopped"). The
   * bench says it under the state's name and hands it to the page's `provide`.
   */
  sample?: string;
}

/** What a `bench.tsx` file default-exports. The bench finds these files by itself. */
export interface BenchPage {
  title: string;
  states: BenchState[];
  /**
   * Wraps one state's piece, for a piece that reads the shared data (`useOnAir()`). Give it the
   * provider the data layer exports, and pass it the state's `sample`:
   *
   *   provide: (children, sample) => <OnAirProvider sample={sample}>{children}</OnAirProvider>
   *
   * Without it, the bench uses `provideSample` (./provide.tsx), the one place a default for every
   * page can be set. A state can also wrap itself: `render` returns any node.
   */
  provide?: (children: ReactNode, sample?: string) => ReactNode;
}

export function defineBench(page: BenchPage): BenchPage {
  return page;
}
