import type { ReactNode } from 'react';
import { defineBench } from '../../bench/types';
import { SCREENS, type StackedScreen } from '../../shell/screens';
import { ScreenFrame } from '../../theme';
import More from '../more';
import Wide from './index';

/** The room the side panel has at 1180 by 820: 400 px wide, under the strip and the bottom keys. */
function Side({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: 594 }}>
      {children}
    </div>
  );
}

/** More as the shell frames it (the bench does not have the shell's own function for it). */
const framed = (name: StackedScreen) => (
  <ScreenFrame title={SCREENS[name].title} aside={SCREENS[name].aside}>
    <More />
  </ScreenFrame>
);

export default defineBench({
  title: 'wide',
  states: [
    {
      name: 'Map',
      render: () => (
        <Side>
          <Wide preview="map" />
        </Side>
      ),
    },
    {
      name: 'Guide',
      render: () => (
        <Side>
          <Wide preview="guide" />
        </Side>
      ),
    },
    {
      name: 'Map, nothing playing',
      sample: 'stopped',
      render: () => (
        <Side>
          <Wide preview="map" />
        </Side>
      ),
    },
    {
      name: 'More in the panel',
      render: () => (
        <Side>
          <Wide screen="more" renderScreen={framed} preview="map" />
        </Side>
      ),
    },
  ],
});
