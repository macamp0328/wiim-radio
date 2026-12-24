import { Key } from '../../theme';
import './size.css';
import { setKeySize, useKeySize } from './size';

const flip = (big: boolean) => setKeySize(big ? 'small' : 'big');

/** A small letter and a big one: the same mark on both keys. */
function Letters() {
  return (
    <span className="size-letters" aria-hidden="true">
      <span>A</span>
      <span>A</span>
    </span>
  );
}

/**
 * BIGGER, beside More (#346): stays down while the station keys are big. Out of sight only where the
 * header has no room for it (size.css); the row in More is there on every page.
 */
export function SizeKey() {
  const big = useKeySize() === 'big';
  return (
    <Key
      className="size-key"
      depth="low"
      stack
      font="label"
      latched={big}
      aria-label="Bigger station keys"
      onClick={() => flip(big)}
    >
      <Letters />
      <span>BIGGER</span>
    </Key>
  );
}

/** The same choice as a row of More. */
export function SizeRow() {
  const big = useKeySize() === 'big';
  return (
    <Key className="link-row size-row" latched={big} onClick={() => flip(big)}>
      <Letters />
      <span className="link-row-text">
        <span className="link-row-title">Bigger station keys</span>
        <span className="link-row-sub">{big ? 'On: one to a row' : 'Off: three to a row'}</span>
      </span>
    </Key>
  );
}
