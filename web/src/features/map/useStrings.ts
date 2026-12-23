// Makes the strings answer a finger or a mouse. It redraws the paths marked `data-string` itself,
// so that a moving string does not draw the whole page again. Nothing runs while every string is
// still and none is on air, while the map is not on screen, while the tab is hidden, or under
// "reduce motion".
import { useEffect, useState } from 'react';
import { useReducedMotion } from '../../theme';
import { MAP_WIDTH, type Point } from './geo';
import { against, brushes, hold, type Pluck, release, settled, stringPath } from './strings';

export interface Strings {
  /** Each station's string, by slot: from its pin to the roof. */
  ties: ReadonlyMap<string, readonly [Point, Point]>;
  /** The slot of the station on air, whose string never quite rests. */
  onAir: string | null;
  /** The drawing's top edge and height in map units, as its viewBox has them. */
  top: number;
  height: number;
}

/** Returns the ref for the element that holds the drawing (and takes the finger). */
export function useStrings({ ties, onAir, top, height }: Strings) {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const still = useReducedMotion();

  useEffect(() => {
    if (!stage || still || !ties.size) return;
    const plucks = new Map<string, Pluck>();
    let frame = 0;
    let shown = true;
    let last: Point | null = null;
    const now = () => performance.now() / 1000;

    const draw = (time: number) => {
      for (const path of stage.querySelectorAll<SVGPathElement>('path[data-string]')) {
        const id = path.dataset.string as string;
        const tie = ties.get(id);
        if (!tie) continue;
        path.setAttribute(
          'd',
          stringPath(tie[0], tie[1], time, plucks.get(id) ?? null, id === onAir),
        );
      }
    };
    const awake = () => shown && !document.hidden && (plucks.size > 0 || onAir !== null);
    const tick = () => {
      frame = 0;
      const time = now();
      draw(time);
      for (const [id, pluck] of plucks) if (settled(pluck, time)) plucks.delete(id);
      // one more drawing puts the ones that just stopped dead straight
      if (awake()) run();
      else draw(time);
    };
    const run = () => {
      frame ||= requestAnimationFrame(tick);
    };
    const wake = () => {
      if (awake()) run();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const place = (event: PointerEvent): Point | null => {
      const box = stage.querySelector('svg')?.getBoundingClientRect();
      if (!box?.width) return null;
      return {
        x: ((event.clientX - box.left) * MAP_WIDTH) / box.width,
        y: top + ((event.clientY - box.top) * height) / box.height,
      };
    };
    const move = (event: PointerEvent) => {
      // A second finger is pinching, not brushing.
      if (event.isPrimary === false) return;
      const here = place(event);
      const from = last;
      last = here;
      if (!here || !from) return;
      const time = now();
      for (const [id, [a, b]] of ties) {
        let pluck = plucks.get(id);
        if (!pluck?.held && brushes(from, here, a, b)) {
          pluck = { held: here, amp: 0, since: time, at: 0.5 };
          plucks.set(id, pluck);
        }
        if (pluck?.held) hold(pluck, here, a, b, time);
      }
      if (plucks.size) wake();
    };
    const down = (event: PointerEvent) => {
      if (event.isPrimary === false) return;
      last = place(event);
    };
    // Lifted, gone, or taken by the page to scroll: whatever is held springs back.
    const lift = () => {
      last = null;
      const time = now();
      for (const [id, pluck] of plucks) {
        const tie = ties.get(id);
        if (pluck.held && tie) {
          release(pluck, against(pluck.held, tie[0], tie[1]).side, time);
        }
      }
      wake();
    };

    const events = [
      ['pointerdown', down],
      ['pointermove', move],
      ['pointerup', lift],
      ['pointercancel', lift],
      ['pointerleave', lift],
    ] as const;
    for (const [type, on] of events) stage.addEventListener(type, on);
    document.addEventListener('visibilitychange', wake);
    const watcher =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            shown = entry?.isIntersecting ?? true;
            wake();
          });
    watcher?.observe(stage);
    // The cleanup of the last layout drew its strings over the new ones: tie them again.
    draw(0);
    wake();
    return () => {
      for (const [type, on] of events) stage.removeEventListener(type, on);
      document.removeEventListener('visibilitychange', wake);
      watcher?.disconnect();
      cancelAnimationFrame(frame);
      plucks.clear();
      draw(0);
    };
  }, [stage, still, ties, onAir, top, height]);

  return setStage;
}
