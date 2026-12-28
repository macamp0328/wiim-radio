import { Key } from '../../theme';
import { FigureIcon } from './FigureIcon';
import { setFigures, useFigures } from './setting';

/** The switch for the little figures on the deck, a row of More made like "Button sounds". */
export function FiguresRow() {
  const on = useFigures();
  return (
    <Key className="link-row figures-row" latched={on} onClick={() => setFigures(!on)}>
      <FigureIcon />
      <span className="link-row-text">
        <span className="link-row-title">Little figures</span>
        <span className="link-row-sub">{on ? 'On: one drops by now and then' : 'Off'}</span>
      </span>
    </Key>
  );
}
