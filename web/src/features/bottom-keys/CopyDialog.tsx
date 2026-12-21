import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { copyText, useOnAir } from '../../api';
import { Key } from '../../theme';

/** The whole message selected, ready for the phone's own Copy. */
function selectAll(area: HTMLTextAreaElement | null) {
  area?.focus();
  area?.select();
  area?.setSelectionRange(0, area.value.length);
}

/**
 * The last resort of Share: the message in a box, to copy by hand. It is drawn at the end of the
 * page, so neither a list row nor the Last 10 sheet can clip it or lend it their handwriting.
 */
export function CopyDialog({ text, onClose }: { text: string; onClose: () => void }) {
  const { actions } = useOnAir();
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef(onClose);
  done.current = onClose;

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // A modal dialog keeps Tab inside it and closes on Escape. Without one, it is still a dialog.
    if (typeof box.showModal === 'function') box.showModal();
    else box.setAttribute('open', '');
    selectAll(area.current);
    const closed = () => done.current();
    box.addEventListener('close', closed);
    return () => {
      box.removeEventListener('close', closed);
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  const copy = async () => {
    if (await copyText(text)) {
      actions.toast('Link copied to clipboard', 'ok');
      done.current();
    } else selectAll(area.current);
  };

  return createPortal(
    // Keys and taps stay here: Escape closes this box, not the sheet under it.
    <dialog
      ref={dialog}
      className="bk-copy"
      aria-label="Share link"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <h2>Share link</h2>
      <textarea ref={area} readOnly aria-label="Share message" value={text} />
      <div className="bk-copy-keys">
        <Key tone="teal" depth="low" onClick={() => void copy()}>
          Copy
        </Key>
        <Key depth="low" onClick={() => done.current()}>
          Close
        </Key>
      </div>
    </dialog>,
    document.body,
  );
}
