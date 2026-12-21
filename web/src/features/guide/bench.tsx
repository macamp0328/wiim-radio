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

export default defineBench({
  title: 'guide',
  states: [
    { name: 'The full guide', sample: 'house', render: () => guide },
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
          <Guide />
        </Room>
      ),
    },
  ],
});
