// Bring up to date: the one thing on the Status screen that changes anything, and it asks twice.
//
//   first tap    arms the key: it says how many presets it will write, and to which streamer
//   second tap   on the same key, within ARM_MS: writes (the server saves the old presets first)
//
// Anything else puts it back: a touch or click anywhere else, any other key press, leaving the
// window or hiding the page, ARM_MS passing, another streamer's key, or the streamer no longer
// being one that can be written to. Two taps closer than BOUNCE_MS are one finger bouncing (the
// armed key is in the same place as the idle one), and so is a held Enter key.
import { useEffect, useRef, useState } from 'react';
import type { ApiError, ApplyResult, Device, Result } from '../../api';

export const ARM_MS = 15_000;
export const BOUNCE_MS = 500;

/** Behind the lineup, on, and not held back by a firmware change: only such a streamer has a key. */
export function canBeBroughtUpToDate(d: Device): boolean {
  return d.ok && Boolean(d.presets?.behind) && !d.firmware?.problems?.length;
}

/** What came of the last write to a streamer. */
export interface Said {
  ok: boolean;
  text: string;
  /** The file the old presets were saved in, if any were written. */
  backup?: string;
}

function refusal(error: ApiError): string {
  // No answer is not "nothing happened": the server may still be writing.
  if (error.kind === 'network' || error.kind === 'timeout') {
    return 'The dashboard did not answer, so it is not known whether anything was written.';
  }
  return `Not written. ${error.message}`;
}

export function saidOf(result: Result<ApplyResult>): Said {
  if (!result.ok) return { ok: false, text: refusal(result.error) };
  const a = result.data;
  if (!a.ok) return { ok: false, text: 'Not written. No reason given.' };
  if (!a.written) return { ok: true, text: 'It was already up to date.' };
  return {
    ok: true,
    text: `Done: ${a.written} ${a.written === 1 ? 'preset' : 'presets'} put right. The old ones are saved on the Mac as`,
    backup: a.backup,
  };
}

/** True when the event happened on the armed key itself. */
function onKeyFor(target: EventTarget | null, ip: string): boolean {
  return (
    target instanceof Element && target.closest('[data-apply]')?.getAttribute('data-apply') === ip
  );
}

export function useBringUpToDate(
  streamers: readonly Device[],
  apply: (ip: string) => Promise<Result<ApplyResult>>,
) {
  const [armed, setArmed] = useState<{ ip: string; at: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<Readonly<Record<string, Said>>>({});
  const writing = useRef(false);

  const stillTrue =
    armed !== null && streamers.some((d) => d.ip === armed.ip && canBeBroughtUpToDate(d));

  useEffect(() => {
    if (!armed) return;
    if (!stillTrue) {
      setArmed(null);
      return;
    }
    const disarm = () => setArmed(null);
    const elsewhere = (e: Event) => {
      if (!onKeyFor(e.target, armed.ip)) disarm();
    };
    const typed = (e: KeyboardEvent) => {
      if (!onKeyFor(e.target, armed.ip) || (e.key !== 'Enter' && e.key !== ' ')) disarm();
    };
    const hidden = () => {
      if (document.hidden) disarm();
    };
    const timer = setTimeout(disarm, ARM_MS);
    document.addEventListener('pointerdown', elsewhere, true);
    document.addEventListener('click', elsewhere, true);
    document.addEventListener('keydown', typed, true);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', disarm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', elsewhere, true);
      document.removeEventListener('click', elsewhere, true);
      document.removeEventListener('keydown', typed, true);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', disarm);
    };
  }, [armed, stillTrue]);

  async function tap(device: Device): Promise<void> {
    if (writing.current || !canBeBroughtUpToDate(device)) return;
    const { ip } = device;
    const waited = armed?.ip === ip ? Date.now() - armed.at : null;
    if (waited === null || waited > ARM_MS) {
      setArmed({ ip, at: Date.now() });
      setSaid(({ [ip]: _old, ...rest }) => rest);
      return;
    }
    if (waited < BOUNCE_MS) return;
    setArmed(null);
    writing.current = true;
    setBusy(ip);
    try {
      const result = await apply(ip);
      setSaid((all) => ({ ...all, [ip]: saidOf(result) }));
    } finally {
      writing.current = false;
      setBusy(null);
    }
  }

  return {
    armedIp: armed && stillTrue ? armed.ip : null,
    busyIp: busy,
    said,
    tap,
    disarm: () => setArmed(null),
  };
}
