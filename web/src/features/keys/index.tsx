import { type CSSProperties, useEffect, useId, useState } from 'react';
import type { StationRow } from '../../api';
import { Panel, useReducedMotion } from '../../theme';
import { useTunedOnAir } from '../tuning';
import './keys.css';
import { StationKey } from './StationKey';

/** Where Last 10 of one station lives (#74). */
export const last10Hash = (slot: number) => `#/last10/${slot}`;

function openLast10(st: StationRow) {
  window.location.hash = last10Hash(st.slot);
}

/**
 * The tray's foot slides with the strip (keys.css). The stations arriving move it too, and that is
 * no strip folding: it may slide only once they have been painted, so that it is in its place when
 * they first show and no key shifts under a finger, the hosted site's included (#93).
 */
function useSettled(count: number): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!count) return;
    // Two frames: the first is asked for before the stations are painted, the second after.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setSettled(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [count]);
  return settled;
}

/**
 * The tray of station keys: three to a row, one deep key per station, scrolling inside the deck
 * (no rail; the row peeking in at the bottom is the hint). Tap tunes, long press or Shift+Enter
 * shows that station's last songs.
 */
export default function Keys() {
  const { onAir, tuning } = useTunedOnAir();
  const { stations, mode, switching, actions } = onAir;
  // The tuning-in show (#81) on the one key it is about. Nothing under "reduce motion".
  const tune = tuning.motion && tuning.phase !== 'idle' ? tuning.phase : undefined;
  const reduced = useReducedMotion();
  const settled = useSettled(stations.length);
  const hintId = useId();
  const tuneTo = (st: StationRow) => {
    // One switch at a time: the server answers 409 busy, and the page says so without asking.
    if (mode === 'house' && switching) {
      if (switching.slot !== st.slot) actions.toast(`Switching to ${switching.name}`, 'warn');
      return;
    }
    if (!st.canPlay) {
      // Nothing to ask the server: say why the key is washed out.
      actions.toast(
        mode === 'house'
          ? 'The speakers are off or not answering'
          : `No stream to play for ${st.name} on this phone`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  return (
    <Panel
      tone="tray"
      as="section"
      className="keys-tray"
      aria-label="Stations"
      data-settled={settled ? 'true' : undefined}
      style={{ '--keys-count': stations.length } as CSSProperties}
    >
      <span id={hintId} className="visually-hidden">
        Press and hold, or press Shift and Enter, to see its last 10 songs.
      </span>
      <ul
        className="keys-grid"
        data-scroll-in={reduced ? 'false' : 'true'}
        data-busy={mode === 'house' && switching ? 'true' : undefined}
      >
        {stations.map((st) => (
          <li key={st.slot} className="keys-cell">
            <StationKey
              station={st}
              onTune={tuneTo}
              onLast10={openLast10}
              hintId={hintId}
              tune={st.slot === tuning.slot ? tune : undefined}
              asleep={onAir.locked}
              waiting={mode === 'house' && switching !== null}
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
