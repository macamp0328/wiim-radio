import { useOnAir } from '../../api';
import { Key } from '../../theme';
import { FigureIcon } from './FigureIcon';
import { setFigures, useFigures } from './setting';
import { figuresShown } from './shown';

/** The switch for the little figures on the deck, a row of More made like "Button sounds". */
export function FiguresRow() {
  const { publicSite } = useOnAir();
  const on = useFigures();
  if (!figuresShown(publicSite)) return null;
  return (
    <Key className="link-row figures-row" latched={on} onClick={() => setFigures(!on)}>
      <FigureIcon />
      <span className="link-row-text">
        <span className="link-row-title">Little figures</span>
        <span className="link-row-sub">{on ? 'On: they hang about the deck' : 'Off'}</span>
      </span>
    </Key>
  );
}
