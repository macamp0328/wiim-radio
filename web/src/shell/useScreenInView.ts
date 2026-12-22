// A phone on its side is laid out wide but scrolls as one page, and its side panel starts below the
// fold (shell.css). A screen that opened there would not be seen, so the page scrolls to it.
import { useEffect, useRef } from 'react';
import type { View } from './useScreenNav';

/** These cover the page, whatever it has scrolled to; it is still there when they close. */
const COVERS: readonly View[] = ['last10', 'screensaver'];
/** The side panel's own two views: from one of these to the deck, nothing opens or closes. */
const PANEL: readonly View[] = ['map', 'guide'];

export function useScreenInView(view: View, wide: boolean): void {
  const before = useRef<{ view: View; wide: boolean } | null>(null);

  // Call this after useScreenNav: focus has moved by then.
  useEffect(() => {
    // Opened by its address, or the phone was turned: the same as a screen that opens now.
    const from = before.current?.wide === wide ? before.current.view : null;
    before.current = { view, wide };
    if (from === view || COVERS.includes(view) || (from && COVERS.includes(from))) return;

    const shell = document.querySelector<HTMLElement>('.shell');
    const side = shell?.querySelector('.shell-side');
    if (!shell || !side || getComputedStyle(shell).overflowY !== 'auto') return;

    if (view === 'deck') {
      if (from && !PANEL.includes(from)) shell.scrollTop = 0;
      return;
    }
    side.scrollIntoView({ block: 'start' });
    // Back on the row that led on: that row, wherever it is in the screen.
    const at = document.activeElement;
    if (at && side.contains(at)) at.scrollIntoView({ block: 'nearest' });
  }, [view, wide]);
}
