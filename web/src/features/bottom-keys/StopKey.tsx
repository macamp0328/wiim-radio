// The red Stop key: one part, on the deck's bottom row and, over whatever covers the deck, in the
// same corner again (#237). Pressing it stops the sound and leaves you where you are.
import { useOnAir } from '../../api';
import { Key, StopIcon } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import { nothingToStop } from './nothingToStop';

export function StopKey() {
  const onAir = useOnAir();
  const { stopping, actions } = onAir;
  const faded = nothingToStop(onAir);
  return (
    /* Faded when there is nothing to stop, and it still sends if pressed: the page's news can be
       30 s old, so a Stop is never made impossible to press. */
    <Key
      className="bk-stop"
      tone="red"
      aria-label="Stop"
      stack
      font="label"
      latched={stopping ? true : undefined}
      aria-disabled={faded || undefined}
      aria-busy={stopping || undefined}
      onPointerDown={readySound}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.repeat) e.preventDefault();
      }}
      onClick={() => {
        playSound('stop');
        void actions.stop();
      }}
    >
      <StopIcon />
      <span>STOP</span>
    </Key>
  );
}

/**
 * Stop over a screen that covers the deck: laid out as the deck's own row, with the other keys'
 * places left empty, so that on an upright phone it is exactly where the deck's is.
 */
export function CornerStop({ keys, saver }: { keys: number; saver: boolean }) {
  return (
    <div className="corner-stop" data-saver={saver || undefined}>
      <div className="bottom-keys">
        {Array.from({ length: keys - 1 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: empty places, all alike
          <span key={i} className="corner-gap" />
        ))}
        <StopKey />
      </div>
    </div>
  );
}
