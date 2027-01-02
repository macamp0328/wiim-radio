import type { ReactNode } from 'react';
import './frame.css';

/** The screen while it waits for something: its map and card in their places, and words where the land will be. */
export function Waits({ children }: { children: ReactNode }) {
  return (
    <div className="road">
      <div className="road-stage">
        <div className="road-waits" aria-live="polite">
          {children}
        </div>
      </div>
      <div className="road-card" />
    </div>
  );
}
