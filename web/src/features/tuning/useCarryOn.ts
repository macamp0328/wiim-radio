// A keyframe that is taken away leaves its element at rest in one frame: a sign that was three
// quarters warm is dark, a key that leaned is upright. This lets it carry on from where it was.
import { type RefObject, useLayoutEffect, useRef } from 'react';

type Held = { el: Element; from: Keyframe };

/**
 * When `phase` leaves "tuning", every part goes from how it looked at that moment to how it rests,
 * in `ms` (0: it does not). `parts` is a selector inside `root` ('' is the root) and the properties
 * its keyframes had. Leave `phase` out under "reduce motion".
 */
export function useCarryOn(
  root: RefObject<Element | null>,
  phase: string | undefined,
  ms: number,
  parts: Record<string, readonly string[]>,
): void {
  const drawn = useRef(phase);
  const held = useRef<Held[]>([]);
  // Read as the change is drawn: once it is on the page, the keyframes are gone.
  if (drawn.current === 'tuning' && phase !== 'tuning' && ms && root.current) {
    held.current = Object.entries(parts).flatMap(([part, props]) => {
      const found = part ? [...(root.current?.querySelectorAll(part) ?? [])] : [root.current];
      return found.flatMap((el) => {
        if (!el) return [];
        const now = getComputedStyle(el);
        return [{ el, from: Object.fromEntries(props.map((p) => [p, now.getPropertyValue(p)])) }];
      });
    });
  }
  useLayoutEffect(() => {
    drawn.current = phase;
    for (const { el, from } of held.current) {
      el.animate?.([from, {}], { duration: ms, easing: 'ease-out' });
    }
    held.current = [];
  }, [phase, ms]);
}
