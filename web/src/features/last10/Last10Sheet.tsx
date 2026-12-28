// The Last 10 sheet and its way on and off the page (#169). The paper comes out of the key that
// opened it and goes back into it (slip.ts); this keeps the sheet on the page while it does.
//
// Nothing waits for the paper: the address, the focus and the deck change at once, and the sheet
// that is still seen on its way out can no longer be used.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOnAir } from '../../api';
import { Sheet } from '../../theme';
import { songLines } from './lines';
import { inReach, type SheetParts, Slip, slips, takeComing } from './slip';
import { endTurn } from './turn';

export interface Last10SheetProps {
  /** The sheet's address, or null when it is closed. No slot: the playing station. */
  at: { slot?: string } | null;
  onClose: () => void;
  /** A wide window: the paper lies in the column, and the deck stays in use. */
  beside?: boolean;
  children: (slot: string | undefined) => ReactNode;
}

/** The key a sheet belongs to that did not come out of one (its address was opened). */
function keyFor(slot: string | undefined): HTMLElement | null {
  const key = document.querySelector<HTMLElement>(
    slot === undefined ? '.shell .bk-last10' : `.shell .stkey[data-station="${CSS.escape(slot)}"]`,
  );
  return key && inReach(key) ? key : null;
}

export function Last10Sheet({ at, onClose, beside, children }: Last10SheetProps) {
  const { stations, playing, history } = useOnAir();
  const parts = useRef<SheetParts>(null);
  const paper = useRef<Slip | null>(null);
  /** The key the sheet came out of. */
  const from = useRef<HTMLElement | null>(null);
  // What the sheet shows: where it is, or on its way out where it was.
  const [shown, setShown] = useState(at);
  if (at && (!shown || shown.slot !== at.slot)) setShown(at);
  const open = at !== null;
  const slot = at?.slot;

  const linesOf = (of: number | undefined) => {
    const station = of === undefined ? playing : stations.find((s) => s.slot === of);
    return songLines(station, station ? history[station.slot]?.data?.entries : undefined);
  };
  const lines = useRef(linesOf);
  lines.current = linesOf;

  // The songs came while the paper is out.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `history` is when to write again
  useEffect(() => {
    for (const slip of slips) slip.write(lines.current(slip.slot));
    paper.current?.refit();
  }, [history]);

  // Any other key or link to a Last 10 (the bottom row, the strip, the map) has a slip too.
  useEffect(() => {
    if (open) return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.<HTMLElement>('a[href^="#/last10"]');
      if (!link || link.closest('[inert]')) return;
      const of = link.getAttribute('href')?.split('/')[2];
      const number = of === undefined ? undefined : Number(of);
      new Slip(link, number, lines.current(number)).send();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [open]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: another slot is another sheet
  useLayoutEffect(() => {
    if (!open || !parts.current) return;
    endTurn(parts.current.sheet); // another list: it does not turn with the last one's paper
    const old = paper.current;
    const came = takeComing();
    if (old?.state === 'leaving' && !old.parted && (!came || came.from === old.from)) {
      // Wanted again before it was gone.
      came?.end();
      old.back();
      return;
    }
    // The paper of another list is still on its way home: it goes on, with a copy of its sheet.
    if (old?.parted) old.release();
    else old?.end(true);
    // The same sheet may still be on the page from the list before: this one starts at its top.
    const body = parts.current.sheet.querySelector('.sheet-body');
    if (body) body.scrollTop = 0;
    paper.current = came?.land(parts.current) ? came : null;
    from.current = came?.from ?? null;
  }, [open, slot]);

  const leaving = !open && shown !== null;
  useLayoutEffect(() => {
    if (!leaving || !parts.current) return;
    endTurn(parts.current.sheet); // closed in the middle of a turn
    // Focus goes back to the key at once, and the key stays where it is.
    if (from.current?.isConnected) from.current.focus({ preventScroll: true });
    const key = from.current && inReach(from.current) ? from.current : keyFor(shown?.slot);
    let slip = paper.current;
    if (key && slip?.from !== key) {
      slip?.end();
      const number = shown?.slot ? Number(shown.slot) : undefined;
      slip = new Slip(key, number, lines.current(number));
    }
    paper.current = slip;
    const gone = () => {
      if (paper.current === slip) paper.current = null;
      setShown(null);
    };
    if (!slip?.home(parts.current, gone)) gone();
  }, [leaving, shown]);

  if (!shown) return null;
  return (
    <Sheet label="Last 10" onClose={onClose} beside={beside} leaving={leaving} parts={parts}>
      {children(shown.slot)}
    </Sheet>
  );
}
