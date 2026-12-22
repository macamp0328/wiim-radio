// No ring on focus the page moved after a touch.
//
// The page moves focus itself: into a sheet or a screen that opens, and back to the key that
// opened it when it closes (#84). Safari counts that as `:focus-visible` even straight after a
// tap, where Chrome does not, so a ring appeared round a key nobody asked about. Here: if the
// last thing the listener did was press the screen or a mouse button, whatever takes focus is
// marked `data-quiet`, which draws no ring (base.css). A key press takes the mark off again.
import { useEffect } from 'react';

/** A field keeps its ring: it says where typing will go. */
const FIELDS = 'input, textarea, select, [contenteditable="true"]';

/** Keys held for a shortcut say nothing about how the listener is getting about. */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

export function useFocusRing(): void {
  useEffect(() => {
    let pressed = false;
    const onPress = () => {
      pressed = true;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || MODIFIERS.has(event.key)) return;
      pressed = false;
      document.activeElement?.removeAttribute('data-quiet');
    };
    const onFocus = (event: FocusEvent) => {
      const at = event.target;
      if (!(at instanceof Element)) return;
      if (pressed && !at.matches(FIELDS)) at.setAttribute('data-quiet', '');
      else at.removeAttribute('data-quiet');
    };
    // On the way down, so nothing that stops an event on its way can hide it.
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('focusin', onFocus, true);
    return () => {
      window.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('focusin', onFocus, true);
    };
  }, []);
}
