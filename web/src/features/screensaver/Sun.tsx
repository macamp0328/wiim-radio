// The sunburst behind the map, in the colour of the station and out of its city. Another station's does not
// jump there: this one goes, and comes back over there in the other colour. One layer and not two that
// cross, since each is two and a half windows square, which is a lot to ask of a TV.
import { type CSSProperties, useEffect, useRef, useState } from 'react';

/** Out, and in again (screensaver.css has the same time). */
export const SUN_MS = 250;

export interface SunProps {
  /** The station it belongs to, or null. */
  of: number | null;
  at: { left: string; top: string };
  tint: string | undefined;
  still: boolean;
}

export function Sun({ of, at, tint, still }: SunProps) {
  const [shown, setShown] = useState(of);
  const same = shown === of;
  // For the same station it is always where the map has its city: the window may be another size.
  const last = useRef({ at, tint });
  if (same) last.current = { at, tint };
  useEffect(() => {
    if (same) return;
    const timer = setTimeout(() => setShown(of), still ? 0 : SUN_MS);
    return () => clearTimeout(timer);
  }, [same, of, still]);
  return (
    <i
      className="saver-sun"
      aria-hidden="true"
      data-live={shown === null ? undefined : 'true'} // it turns until it is gone
      data-away={same ? undefined : 'true'}
      style={{ ...last.current.at, '--saver-tint': last.current.tint } as CSSProperties}
    />
  );
}
