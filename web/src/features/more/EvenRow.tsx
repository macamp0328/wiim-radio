import { useEffect, useSyncExternalStore } from 'react';
import {
  askVolume,
  isEvened,
  onEvenedChange,
  onVolumeAnswer,
  setEvened,
  volumeWorks,
} from '../../api';
import { Key } from '../../theme';
import { EvenIcon } from './EvenIcon';

/**
 * The switch for evening the stations out (#247), a row of More made like "Button sounds". It is
 * not there where the browser ignores a page's volume, as on an iPhone.
 */
export function EvenRow() {
  useEffect(askVolume, []);
  const works = useSyncExternalStore(onVolumeAnswer, volumeWorks);
  const on = useSyncExternalStore(onEvenedChange, isEvened);
  if (!works) return null;
  return (
    <Key className="link-row even-row" latched={on} onClick={() => setEvened(!on)}>
      <EvenIcon />
      <span className="link-row-text">
        <span className="link-row-title">Even out loud stations</span>
        <span className="link-row-sub">{on ? 'On: loud ones play softer' : 'Off'}</span>
      </span>
    </Key>
  );
}
