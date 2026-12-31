// Leaves, snow, petals or fireflies, going by for as long as a station plays or is tuned in. Two or three at a time,
// small, slow and hardly another colour than what they fall past: they are there for whoever looks for a while
// (Miles, 28 Dec 2026). A few would soon be seen to fall in the same places, so each takes a new one every time it
// has gone by, and none comes twice. That is all the script does, about twice a minute; the browser moves them
// without drawing them again, which a TV can keep up for days.
import { type AnimationEvent, type CSSProperties, useLayoutEffect, useRef } from 'react';
import { driftOf, type Sky } from './sky';

/**
 * One round of each, in seconds: most of it falling, the end of it out of sight (saver-fall). `size` is times the
 * smallest: the nearer one is a little larger and faster. The times are prime, so they never fall in step.
 */
const BITS = [
  { fall: 89, swing: 17, size: 1, from: 0.12 },
  { fall: 73, swing: 13, size: 1.25, from: 0.68 },
  { fall: 61, swing: 11, size: 1.6, from: 0.4 },
] as const;

/** How far across the nth one falls, 0 to 1: far from the one before, and never the same (the golden section). */
export const placeOf = (n: number) => Math.round(((n * 0.618034 + 0.21) % 1) * 1000) / 1000;

/**
 * The sunburst belongs to the map's own box, and this has to lie on it with everything else in front. So it
 * is in that box too, and laid out over the whole window from there.
 */
function useWindowOf() {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const mine = el.current;
    const stage = mine?.parentElement;
    const all = stage?.closest<HTMLElement>('.saver-drift');
    if (!mine || !stage || !all) return;
    const lay = () => {
      // The map is drawn smaller on a page zoomed far in (screensaver.css), and counts in its own px.
      const zoom = stage.currentCSSZoom ?? 1;
      Object.assign(mine.style, {
        left: `${-stage.offsetLeft * zoom}px`,
        top: `${-stage.offsetTop * zoom}px`,
        width: `${all.clientWidth}px`,
        height: `${all.clientHeight}px`,
      });
    };
    lay();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(lay);
    watcher.observe(stage);
    watcher.observe(all);
    return () => watcher.disconnect();
  }, []);
  return el;
}

/** In front of the sunburst, behind everything else. */
export function Weather({ sky }: { sky: Sky }) {
  const el = useWindowOf();
  const fallen = useRef<number>(BITS.length);
  // It has just gone out of sight, and starts again from the top somewhere else. Its swing goes round too.
  const again = (event: AnimationEvent<HTMLElement>) => {
    if (event.animationName !== 'saver-fall') return;
    event.currentTarget.style.setProperty('--bit-x', String(placeOf(fallen.current++)));
  };
  return (
    <div ref={el} className="saver-weather" data-kind={driftOf(sky)} aria-hidden="true">
      {BITS.map((bit, i) => (
        <i
          key={bit.fall}
          onAnimationIteration={again}
          style={
            {
              '--bit-x': placeOf(i),
              '--bit-fall': `${bit.fall}s`,
              '--bit-swing': `${bit.swing}s`,
              '--bit-near': bit.size,
              '--bit-from': -bit.from,
            } as CSSProperties
          }
        >
          <b />
        </i>
      ))}
    </div>
  );
}
