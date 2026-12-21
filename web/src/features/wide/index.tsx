import type { ReactNode } from 'react';
import type { StackedScreen } from '../../shell/screens';
import { Stub } from '../../theme';

// Stub from #63. The session that builds this piece (#83) replaces the files in this folder.
//
// The shell mounts this as the side panel, and only when the window is wide (900 px and up).
// Narrow, it is not mounted at all.
export interface WideProps {
  /** The screen the address bar names (`#/map` -> 'map'), or null on the deck itself. */
  screen?: StackedScreen | null;
  /** Draws a screen framed exactly as the narrow layout would, to show it in the side panel. */
  renderScreen?: (name: StackedScreen) => ReactNode;
}

export default function Wide({ screen, renderScreen }: WideProps) {
  return (
    <>
      <Stub name="wide" issue="#83" />
      {screen && renderScreen ? renderScreen(screen) : null}
    </>
  );
}
