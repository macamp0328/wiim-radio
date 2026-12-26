// The column of a wide window (#193): the Guide as a thin list. The screens under More open here
// too, so the deck stays in view. Last 10 lies over this column by itself
// (features/last10, placed by shell.css).
import type { ReactNode } from 'react';
import type { StackedScreen } from '../../shell/screens';
import { GuideList } from '../guide/GuideList';
import './wide.css';

// The shell mounts this as the side panel, and only when the window is wide (WIDE_QUERY).
// Narrow, it is not mounted at all.
export interface WideProps {
  /** The screen the address bar names (`#/more` -> 'more'), or null on the deck itself. */
  screen?: StackedScreen | null;
  /** Draws a screen framed exactly as the narrow layout would, to show it in the side panel. */
  renderScreen?: (name: StackedScreen) => ReactNode;
}

export default function Wide({ screen = null, renderScreen }: WideProps) {
  if (!screen) return <GuideList />;
  return renderScreen?.(screen) ?? null;
}
