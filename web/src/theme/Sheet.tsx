import { type ReactNode, useEffect, useRef } from 'react';
import { CloseIcon } from './icons';

export interface SheetProps {
  /** Names the dialog for screen readers. */
  label: string;
  /** Called by the close key, by Escape, and by a tap on the dim area outside. */
  onClose: () => void;
  children?: ReactNode;
}

/**
 * A handwritten sheet that unfolds over the deck, with the deck dimmed behind it (screen D).
 * The shell draws it round Last 10. The feature fills it, starting with its own heading
 * (Caveat 700, 26 px, with a ruled line under it); the close key sits at the sheet's top right
 * and the first child leaves 44 px for it.
 */
export function Sheet({ label, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <>
      <div className="sheet-scrim" aria-hidden="true" onClick={onClose} />
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        ref={ref}
        tabIndex={-1}
      >
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          <CloseIcon size={20} />
        </button>
        <div className="sheet-body">{children}</div>
      </div>
    </>
  );
}
