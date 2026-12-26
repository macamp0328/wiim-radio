// The crawl moves by a share of its own width, so when a station somewhere in it changes song, and its
// words are longer, every word on the bar was somewhere else on the next frame. This puts the crawl's
// clock where the first words you can read are where they were.
import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { TickerItem } from './words';

type Seen = { slot: string; words: string; left: number };

/** Where on the way round (0 to 1) the crawl must be to lie `by` px further to the right. */
export function movedOn(part: number, by: number, half: number): number {
  const at = (part - by / half) % 1;
  return at < 0 ? at + 1 : at;
}

/** The words on the bar, from the left, that begin or go on inside it. */
function inSight(run: HTMLElement): Seen[] {
  const view = run.parentElement?.getBoundingClientRect();
  if (!view) return [];
  return [...run.querySelectorAll<HTMLElement>('[data-also]')].flatMap((el) => {
    const box = el.getBoundingClientRect();
    const seen = box.right > view.left && box.left < view.right;
    return seen
      ? [{ slot: el.dataset.also ?? '', words: el.textContent ?? '', left: box.left }]
      : [];
  });
}

export function useKeepPlace(run: RefObject<HTMLElement | null>, items: readonly TickerItem[]) {
  const words = items.map((item) => `${item.slot} ${item.name} ${item.line}`).join('\n');
  const drawn = useRef(words);
  const before = useRef<Seen[]>([]);
  // Read as the change is drawn: once it is on the page, the old places are gone.
  if (drawn.current !== words && run.current) before.current = inSight(run.current);
  // biome-ignore lint/correctness/useExhaustiveDependencies: new words are why it looks
  useLayoutEffect(() => {
    drawn.current = words;
    const old = before.current;
    before.current = [];
    const el = run.current;
    const crawl = el?.getAnimations?.()[0];
    const lasts = Number(crawl?.effect?.getComputedTiming().duration);
    const half = (el?.getBoundingClientRect().width ?? 0) / 2;
    if (!el || !crawl || !old.length || !lasts || !half) return;
    const now = new Map(
      [...el.querySelectorAll<HTMLElement>('ul:first-child [data-also]')].map((one) => [
        one.dataset.also ?? '',
        one,
      ]),
    );
    // One whose words are the same, or its end would hold still and its beginning jump.
    const anchor =
      old.find((one) => now.get(one.slot)?.textContent === one.words) ??
      old.find((one) => now.has(one.slot));
    const to = anchor && now.get(anchor.slot);
    if (!to) return;
    const by = anchor.left - to.getBoundingClientRect().left;
    const part = (Number(crawl.currentTime ?? 0) % lasts) / lasts;
    crawl.currentTime = movedOn(part, by, half) * lasts;
  }, [words, run]);
}
