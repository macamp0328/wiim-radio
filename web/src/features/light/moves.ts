/**
 * The sign's answer to a tap, on the beat of its sound: how it moves and how its letters flicker.
 * Both are keyframes for `Element.animate`, over `ms`. `hits` are in seconds from the tap, in order.
 */
export function moves(hits: number[]): { box: Keyframe[]; ink: Keyframe[]; ms: number } {
  const whole = (hits.at(-1) ?? 0) + 0.35;
  const box: Keyframe[] = [{ offset: 0, transform: 'none' }];
  const ink: Keyframe[] = [{ offset: 0, opacity: 1 }];
  hits.forEach((hit, i) => {
    const peak = (hit + 0.03) / whole;
    const back = (hit + 0.1) / whole;
    box.push(
      { offset: peak, transform: `scale(1.07) rotate(${i % 2 ? 1 : -1}deg)` },
      { offset: back, transform: 'none' },
    );
    ink.push({ offset: peak, opacity: 0.5 }, { offset: back, opacity: 1 });
  });
  box.push({ offset: 1, transform: 'none' });
  ink.push({ offset: 1, opacity: 1 });
  return { box, ink, ms: Math.round(whole * 1000) };
}
