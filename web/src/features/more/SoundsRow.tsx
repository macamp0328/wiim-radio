import { Key } from '../../theme';
import { setSounds, useSounds } from '../../theme/sounds';

/** The switch for the deck's sounds (#190), a row of More: it stays down while they are on. */
export function SoundsRow() {
  const on = useSounds();
  return (
    <Key className="link-row sounds-row" latched={on} onClick={() => setSounds(!on)}>
      <span className="sounds-note" aria-hidden="true">
        ♪
      </span>
      <span className="link-row-text">
        <span className="link-row-title">Button sounds</span>
        <span className="link-row-sub">{on ? 'On: Stop, ON AIR, stations' : 'Off'}</span>
      </span>
    </Key>
  );
}
