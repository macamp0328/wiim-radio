// A song that has just started joins the list at its top. The ones that were there slide down to
// make room for it, instead of standing one line lower on the next frame, under a finger.
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { moves } from './slip';

export const SLIDE_MS = 300;

/** `lines` are their keys, in order. */
export function useSlideDown(list: RefObject<HTMLElement | null>, lines: string[]): void {
  const now = lines.join('\n');
  const drawn = useRef(now);
  const was = useRef(new Map<string, number>());
  // Read as the change is drawn, not when they were laid out: the phone may have been turned since.
  if (drawn.current !== now) {
    const names = drawn.current.split('\n');
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    was.current = new Map(rows.map((row, i) => [names[i] ?? '', row.offsetTop]));
  }
  useLayoutEffect(() => {
    drawn.current = now;
    const names = now.split('\n');
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const before = was.current;
    was.current = new Map();
    const body = list.current?.closest('.sheet-body');
    // Further down the browser holds what is read where it is, and nothing is seen to move.
    if (!before.size || (body && body.scrollTop > 0) || !moves()) return;
    // Another station's songs, or a list read afresh: they are not the same lines, lower down.
    if (!names.some((name) => before.has(name))) return;
    rows.forEach((row, i) => {
      const old = before.get(names[i] ?? '');
      const by = old === undefined ? 0 : old - row.offsetTop;
      if (by) {
        row.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
          duration: SLIDE_MS,
          easing: 'ease-out',
        });
      } else if (old === undefined) {
        row.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], SLIDE_MS);
      }
    });
  }, [now, list]);
}
