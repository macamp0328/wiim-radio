// Tuning in (screen B, issue #81). The motion is worn by the pieces themselves: the ON AIR light
// warms up, the strip sweeps its dial and the station key shivers and throws rings. This folder
// holds how long that lasts (machine.ts), the hook the pieces read (useTuning.ts), the strip's
// dial (TuningSweep.tsx) and every keyframe (tuning.css).
import { useTunedOnAir } from './useTuning';

export { FAIL_MS, LOCK_MS, SETTLE_MS, TUNE_MAX_MS, TUNE_MIN_MS } from './machine';
export { TuningSweep } from './TuningSweep';
export { useCarryOn } from './useCarryOn';
export { HICCUP_MS, useCatchingUp } from './useCatchingUp';
export { type Tuning, TuningPreview, useTunedOnAir } from './useTuning';

/**
 * The shell's engine slot. It draws nothing over the deck: it only keeps watching the store, so a
 * switch is followed from its start whichever pieces happen to be on the page.
 */
export default function TuningWatch() {
  useTunedOnAir();
  return null;
}
