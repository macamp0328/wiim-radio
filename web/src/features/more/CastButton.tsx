import { deviceWord, lineText, useOnAir, whereLine } from '../../api';
import { CastIcon, Key } from '../../theme';

/**
 * Google's Cast button (#334), where a station can be chosen: in the header beside More, and at the head of a screen
 * that covers the deck (`small`). Google's terms want it there, in Google's own drawing, on every page with something to
 * cast (docs/casting.md). With no cast it opens Chrome's list of TVs. With one it leads to the row in More, which says how
 * it is, turns the TV up and down and lets go of it.
 */
export function CastButton({ small = false }: { small?: boolean }) {
  const { cast, publicSite, actions } = useOnAir();
  const { phase } = cast;
  if (phase === 'off' && !(cast.there && publicSite)) return null;
  const waiting = phase === 'opening' || phase === 'connecting' || phase === 'moving';
  const on = phase === 'on' || phase === 'reconnecting';
  const label =
    phase === 'off'
      ? `Cast to a TV: this ${deviceWord()} is the remote`
      : phase === 'opening'
        ? 'Cast to a TV: choose one'
        : `${lineText(whereLine(cast))}. Volume and letting go`;
  return (
    <Key
      className={small ? 'cast-button cast-button-small' : 'cast-button'}
      depth={small ? 'flat' : 'low'}
      latched={phase !== 'off'}
      aria-label={label}
      // Chrome's own list is open: there is nothing here to press.
      aria-disabled={phase === 'opening' || undefined}
      stack
      onClick={() => {
        if (phase === 'off') actions.castTap();
        else if (phase !== 'opening') window.location.hash = '#/more';
      }}
    >
      <CastIcon size={small ? 21 : undefined} on={on} waiting={waiting} />
      {small ? null : <span>Cast</span>}
    </Key>
  );
}
