// The wall sorted another way: the rows go to their new places from where they are, instead of all being
// somewhere else on the next frame. Pressed again on the way, they turn round from there.
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { zoomOf } from './zoom';

export const SORT_MS = 300;
const MINE = 'stations-sort';

type Place = { top: number; seen: boolean };

/** Where each thing on the wall is drawn at this moment, from the wall's own top. */
function places(wall: HTMLElement): Map<HTMLElement, Place> {
  const zoom = zoomOf(wall);
  const { top } = wall.getBoundingClientRect();
  const view = (wall.closest('.screen-body') ?? wall).getBoundingClientRect();
  return new Map(
    ([...wall.children] as HTMLElement[]).map((el) => {
      const box = el.getBoundingClientRect();
      const seen = box.bottom > view.top && box.top < view.bottom;
      return [el, { top: (box.top - top) / zoom, seen }];
    }),
  );
}

/** Call what it returns just before the change: `sorted` is what says that it has been made. */
export function useSorted(
  wall: RefObject<HTMLElement | null>,
  sorted: boolean,
  reduced: boolean,
): () => void {
  const was = useRef(new Map<HTMLElement, Place>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs when the wall has been sorted, and only then
  useLayoutEffect(() => {
    const before = was.current;
    was.current = new Map();
    const list = wall.current;
    if (!list || !before.size || reduced || !list.animate) return;
    for (const el of before.keys()) {
      for (const film of el.getAnimations()) if (film.id === MINE) film.cancel();
    }
    const height = (list.closest('.screen-body') ?? list).clientHeight;
    const now = places(list);
    for (const [el, { top, seen }] of now) {
      const old = before.get(el);
      if (!old) {
        if (seen) el.animate({ opacity: [0, 1] }, { id: MINE, duration: SORT_MS });
      } else {
        // One that comes from far off comes from just out of sight.
        const by = old.top - top;
        const from = old.seen ? by : Math.max(-height, Math.min(height, by));
        el.animate(
          { translate: [`0 ${from}px`, '0 0'] },
          { id: MINE, duration: SORT_MS, easing: 'ease-out' },
        );
      }
    }
    // The heads of the groups go twice as fast as they came.
    for (const [el, { top, seen }] of before) {
      if (!seen || now.has(el)) continue;
      const left = el.cloneNode(true) as HTMLElement;
      left.setAttribute('aria-hidden', 'true');
      left.classList.add('is-leaving');
      left.style.top = `${list.offsetTop + top}px`;
      list.parentElement?.append(left);
      left.animate({ opacity: [1, 0] }, { duration: SORT_MS / 2 }).onfinish = () => left.remove();
    }
  }, [sorted]);

  return () => {
    if (wall.current) was.current = places(wall.current);
  };
}
