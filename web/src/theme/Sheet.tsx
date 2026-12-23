import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { CloseIcon } from './icons';

export interface SheetProps {
  /** Names the dialog for screen readers. */
  label: string;
  /** Called by the close key, by Escape, and by a tap on the dim area outside. */
  onClose: () => void;
  /** It is closed, and still seen on its way out: nothing of it can be used or read. */
  leaving?: boolean;
  /** It lies beside the page instead of over it: the rest of the page is still used. */
  beside?: boolean;
  /** Its elements, for whoever moves it (features/last10). It has no motion of its own. */
  parts?: Ref<{ window: HTMLElement; sheet: HTMLElement; scrim: HTMLElement }>;
  children?: ReactNode;
}

/**
 * A handwritten sheet over the deck, with the deck dimmed behind it (screen D). The shell draws it
 * round Last 10. The feature fills it, starting with its own heading (Caveat 700, 26 px, with a
 * ruled line under it); the close key sits at the sheet's top right and the first child leaves
 * 44 px for it.
 */
export function Sheet({
  label,
  onClose,
  leaving = false,
  beside = false,
  parts,
  children,
}: SheetProps) {
  const pane = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  /** This press began on the dim area. */
  const pressed = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;

  useImperativeHandle(parts, () => ({
    window: pane.current as HTMLElement,
    sheet: ref.current as HTMLElement,
    scrim: scrim.current as HTMLElement,
  }));

  useEffect(() => {
    if (leaving) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // Where it is, it stays: a key half in view would else pull the whole tray along.
      previous?.focus?.({ preventScroll: true });
    };
  }, [leaving]);

  return (
    <>
      <div
        className="sheet-scrim"
        aria-hidden="true"
        inert={leaving}
        ref={scrim}
        // Pressing here, or lifting the finger that opened the sheet, leaves the focus in it.
        onMouseDown={(event) => event.preventDefault()}
        onPointerDown={() => {
          pressed.current = true;
        }}
        onClick={(event) => {
          // The finger that opened the sheet is still down, and must not close it when it lifts.
          // (A click from the keyboard or a script has no presses: detail 0.)
          if (pressed.current || !event.detail) onClose();
          pressed.current = false;
        }}
      />
      <div className="sheet-window" ref={pane} inert={leaving}>
        <div
          className="sheet"
          {...(leaving ? null : { role: 'dialog', 'aria-modal': !beside, 'aria-label': label })}
          ref={ref}
          tabIndex={-1}
        >
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            <CloseIcon size={20} />
          </button>
          <div className="sheet-body">{children}</div>
        </div>
      </div>
    </>
  );
}
