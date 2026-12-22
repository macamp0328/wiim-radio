import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import Guide from './index';
import { afterRestart, missingSchedule, WithoutGuide, WithSet } from './samples';

/** The room a screen gives the Guide: a column with a height, which the grid fills. */
function Room({
  children,
  width,
  height = 660,
}: {
  children: ReactNode;
  width?: number;
  height?: number;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width, maxWidth: '100%', height }}>
      {children}
    </div>
  );
}

const guide = (
  <Room>
    <Guide />
  </Room>
);

/** The box after a show was tapped: the show on now of one station. */
const tapped = (slot: number) => (
  <Room>
    <Guide tapped={slot} />
  </Room>
);

export default defineBench({
  title: 'guide',
  states: [
    { name: 'The full guide', sample: 'house', render: () => guide },
    { name: 'A show tapped', sample: 'house', render: () => tapped(2) },
    { name: 'The playing show tapped', sample: 'house', render: () => tapped(4) },
    { name: 'A show with little to say', sample: 'house', render: () => tapped(6) },
    { name: 'Tapped while the house switches', sample: 'switching', render: () => tapped(2) },
    { name: 'Tapped with the speakers off', sample: 'no-speakers', render: () => tapped(5) },
    { name: 'Eighteen stations', sample: 'padded', render: () => guide },
    { name: 'Loading', render: () => <WithoutGuide how="loading">{guide}</WithoutGuide> },
    { name: 'Just after a restart', render: () => <WithSet make={afterRestart}>{guide}</WithSet> },
    { name: 'Failed to load', render: () => <WithoutGuide how="failed">{guide}</WithoutGuide> },
    {
      name: 'No schedule for two stations',
      render: () => <WithSet make={missingSchedule}>{guide}</WithSet>,
    },
    {
      name: 'A narrow room (side panel)',
      sample: 'house',
      render: () => (
        <Room width={320} height={460}>
          <Guide tapped={5} />
        </Room>
      ),
    },
  ],
});
