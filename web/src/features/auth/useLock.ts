// Where the lock is: the page's one place that decides whether the deck is asleep. The shell calls it
// and hands the answer to the panel (index.tsx); auth.css reads it from the shell's `data-lock`.
import { type HTMLAttributes, useCallback, useEffect, useState } from 'react';
import { useOnAir } from '../../api';

/**
 * hold     a hosted build before its first answer: only the dark sign, so neither the lock nor an
 *          empty deck shows to someone who is about to see the other
 * locked   the keys are asleep and the panel is over them
 * waking   the first real answer is in: the colours come up and the panel lifts away
 * open     nothing of this is on the page. The Mac's page is never anything else
 */
export type LockPhase = 'hold' | 'locked' | 'waking' | 'open';

/** What the panel says. `later` is too many tries, or a server with a fault. */
export type LockSays = 'nothing' | 'wrong' | 'later' | 'offline';

export interface Lock {
  phase: LockPhase;
  /** For the shell's `data-lock`: the phase, or nothing at all when it is open. */
  attr: LockPhase | undefined;
  /** A password is being tried, or the first answer is on its way. */
  busy: boolean;
  says: LockSays;
  submit(password: string): Promise<void>;
  /** For the box round the station keys: a press on a sleeping key asks for the password. */
  tray: HTMLAttributes<HTMLElement>;
}

/** How long the deck takes to wake. auth.css has the same number (--wake). */
export const WAKE_MS = 900;
/** A wrong password flickers the sign for at least this long, however fast the answer was. */
export const TRY_MS = 600;
export const FIELD_ID = 'lock-password';

/** The hosted site's build sets this (web/README.md). The Mac's build does not. */
const HOSTED = import.meta.env.VITE_ONAIR_HOSTED === '1';

const askForPassword = () => document.getElementById(FIELD_ID)?.focus({ preventScroll: true });

const SLEEPING_TRAY: HTMLAttributes<HTMLElement> = {
  'aria-hidden': true,
  // Before the keys hear of it: a sleeping key gives, and neither tunes nor opens its Last 10.
  onPointerDownCapture: (e) => e.stopPropagation(),
  onMouseDownCapture: (e) => e.preventDefault(), // the focus stays in the field
  onClickCapture: (e) => {
    e.stopPropagation();
    askForPassword();
  },
};
const NOTHING: HTMLAttributes<HTMLElement> = {};

export function useLock(hosted = HOSTED): Lock {
  const { locked, ready, actions } = useOnAir();
  const [was, setWas] = useState(locked);
  const [waking, setWaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState<LockSays>('nothing');

  // While drawing, not after it: no frame may show the awake deck before it has begun to wake.
  if (was !== locked) {
    setWas(locked);
    setWaking(was && !locked);
    setSays('nothing');
  }

  useEffect(() => {
    if (!waking) return;
    // The field is going: whoever uses a keyboard or a screen reader is put at the deck.
    document.querySelector<HTMLElement>('.shell-deck')?.focus({ preventScroll: true });
    const timer = setTimeout(() => setWaking(false), WAKE_MS);
    return () => clearTimeout(timer);
  }, [waking]);

  const { unlock } = actions;
  const submit = useCallback(
    async (password: string) => {
      setBusy(true);
      setSays('nothing');
      const began = performance.now();
      const came = await unlock(password);
      if (came !== 'in') {
        const rest = TRY_MS - (performance.now() - began);
        if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
        setSays(came);
      }
      setBusy(false);
    },
    [unlock],
  );

  const phase: LockPhase = locked
    ? 'locked'
    : waking
      ? 'waking'
      : hosted && !ready
        ? 'hold'
        : 'open';
  return {
    phase,
    attr: phase === 'open' ? undefined : phase,
    busy,
    says,
    submit,
    tray: phase === 'locked' ? SLEEPING_TRAY : NOTHING,
  };
}
