// What the deck pieces call instead of `useOnAir()` when they take part in the tuning-in motion:
// the store's answer with a switch held for as long as its motion lasts, and the motion's phase.
//
//   const { onAir, tuning } = useTunedOnAir();
//
// The light, the keys and the strip each call it. They all read one machine per store, so they
// move together, and the shell has nothing to pass down.
import { createContext, useContext, useLayoutEffect, useSyncExternalStore } from 'react';
import { type Actions, type OnAir, useOnAir } from '../../api';
import { useReducedMotion } from '../../theme';
import { createTuneMachine, type TuneMachine, type TuneView } from './machine';
import './tuning.css';

export interface Tuning extends TuneView {
  /** False under "reduce motion": the same words, with a cross-fade and nothing that moves. */
  motion: boolean;
}

/** A moment of the motion held still in time, for the bench and for tests. */
export const TuningPreview = createContext<(Partial<Tuning> & Pick<Tuning, 'phase'>) | null>(null);

// One machine for each store (its `actions` never change for as long as it lives).
const machines = new WeakMap<Actions, TuneMachine>();

function machineFor(actions: Actions): TuneMachine {
  let machine = machines.get(actions);
  if (!machine) {
    machine = createTuneMachine();
    machines.set(actions, machine);
  }
  return machine;
}

/**
 * The store's answer as the pieces should draw it. For as long as a switch is shown, the station
 * being tuned is the only key held down: the old one has popped up (screen B), even while the
 * house still plays it. That holds too after the store has moved on (the switch landed quickly, or
 * the house's fresh answer is still on its way): the station still reads as being tuned.
 */
export function heldView(onAir: OnAir, view: TuneView): OnAir {
  if (view.phase !== 'tuning' && view.phase !== 'waiting') return onAir;
  const tuned = onAir.stations.find((s) => s.tuning);
  // The store has moved on to another station: the machine is about to follow.
  if (tuned && tuned.slot !== view.slot) return onAir;
  const stations = onAir.stations.map((s) => {
    if (s.slot === view.slot) return s.tuning ? s : { ...s, tuning: true, playing: false };
    return s.playing ? { ...s, playing: false } : s;
  });
  // `playing` is left as the store has it: what is really playing is not ours to change.
  return { ...onAir, stations };
}

export function useTunedOnAir(): { onAir: OnAir; tuning: Tuning } {
  const onAir = useOnAir();
  const reduced = useReducedMotion();
  const preview = useContext(TuningPreview);
  const machine = machineFor(onAir.actions);
  const live = useSyncExternalStore(machine.subscribe, machine.get);
  // Before the screen is painted, so no piece ever shows the moment in between.
  useLayoutEffect(() => machine.see(onAir), [machine, onAir]);
  const view: TuneView = preview
    ? { slot: null, from: null, house: onAir.place === 'house', run: 0, ...preview }
    : live;
  return {
    onAir: heldView(onAir, view),
    tuning: { ...view, motion: preview?.motion ?? !reduced },
  };
}
