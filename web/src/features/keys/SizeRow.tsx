import { Key } from '../../theme';
import './size.css';
import { setKeySize, useKeySize } from './size';

/** The switch for the bigger keys and text (#346), a row of More: it stays down while it is on. */
export function SizeRow() {
  const big = useKeySize() === 'big';
  return (
    <Key
      className="link-row size-row"
      latched={big}
      onClick={() => setKeySize(big ? 'small' : 'big')}
    >
      <span className="size-letters" aria-hidden="true">
        <span>A</span>
        <span>A</span>
      </span>
      <span className="link-row-text">
        <span className="link-row-title">Bigger keys and text</span>
        <span className="link-row-sub">{big ? 'On: one station to a row' : 'Off'}</span>
      </span>
    </Key>
  );
}
