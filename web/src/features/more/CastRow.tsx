import { useId } from 'react';
import { type CastView, deviceWord, rowLine, useOnAir } from '../../api';
import { CastIcon, CastName, Key } from '../../theme';
import { CastVolume } from './CastVolume';

/**
 * "Cast to a TV" (#334), the one control there is for it: a key that stays down from the tap until
 * the TV is let go. Its name never changes and neither does its size; the line under it says how it
 * is. The key keeps the focus through every wait, so it is never `disabled`.
 */
export function CastKey({
  cast,
  onTap,
}: {
  cast: Omit<CastView, 'there' | 'volume'>;
  onTap: () => void;
}) {
  const id = useId();
  const on = cast.phase === 'on' || cast.phase === 'reconnecting';
  return (
    <Key
      className="link-row cast-row"
      latched={cast.phase !== 'off'}
      aria-labelledby={`${id}t`}
      aria-describedby={`${id}s`}
      // Chrome's own list is open: there is nothing here to press.
      aria-disabled={cast.phase === 'opening' || undefined}
      onKeyDown={(e) => {
        // Held down, Enter would let go of what it had just asked for.
        if (e.key === 'Enter' && e.repeat) e.preventDefault();
      }}
      onClick={onTap}
    >
      <span className="link-row-icon">
        <CastIcon size={24} on={on} waiting={cast.phase !== 'off' && !on} />
      </span>
      <span className="link-row-text">
        <span className="link-row-title" id={`${id}t`}>
          Cast to a TV
        </span>
        <span className="link-row-sub" id={`${id}s`}>
          <CastName line={rowLine(cast, deviceWord())} />
        </span>
      </span>
    </Key>
  );
}

export function CastRow() {
  const { cast, publicSite, actions } = useOnAir();
  if (cast.phase === 'off' && !(cast.there && publicSite)) return null;
  return (
    <>
      <CastKey cast={cast} onTap={actions.castTap} />
      <CastVolume cast={cast} onTurn={actions.castVolume} />
    </>
  );
}
