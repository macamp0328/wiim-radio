import { useEffect, useRef, useState } from 'react';
import type { CastView } from '../../api';

/** After the last touch, the TV's own word is waited for this long before the fader follows it again. */
export const SETTLE_MS = 1500;
/** Google asks for steps of 5% at most. */
const STEP = 5;

/**
 * How loud the TV is (#395), under the key while a TV plays. It starts from what the TV says, follows whoever turns it,
 * and says nothing to the TV until it is touched. Where a phone cannot change it, a line says who can.
 */
export function CastVolume({
  cast: { phase, volume },
  onTurn,
}: {
  cast: Pick<CastView, 'phase' | 'volume'>;
  onTurn: (level: number) => void;
}) {
  // The finger wins while it is there, and for a moment after: a TV answers late, with where it was.
  const [mine, setMine] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (volume === null) return null;
  if (volume === 'fixed') {
    return (
      <p className="cast-volume" role="status">
        Turn this TV up or down with its own remote
      </p>
    );
  }
  const value = mine ?? Math.round(volume * 100);
  return (
    <label className="cast-volume" data-away={phase === 'reconnecting' || undefined}>
      <span className="cast-volume-name">TV volume</span>
      <input
        type="range"
        min={0}
        max={100}
        step={STEP}
        value={value}
        disabled={phase === 'reconnecting'}
        aria-valuetext={value === 0 ? 'silent' : `${value} percent`}
        style={{ '--at': `${value}%` } as React.CSSProperties}
        onChange={(e) => {
          const to = Number(e.currentTarget.value);
          setMine(to);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setMine(null), SETTLE_MS);
          onTurn(to / 100);
        }}
      />
    </label>
  );
}
