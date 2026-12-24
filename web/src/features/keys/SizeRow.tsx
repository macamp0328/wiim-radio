import { Key } from '../../theme';
import './size.css';
import { setKeySize, useKeySize } from './size';

/** The switch for the bigger station keys (#346), a row of More: it stays down while they are on. */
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
        <span className="link-row-title">Bigger station keys</span>
        <span className="link-row-sub">{big ? 'On: one to a row' : 'Off: three to a row'}</span>
      </span>
    </Key>
  );
}
