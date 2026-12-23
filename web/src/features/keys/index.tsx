import { type CSSProperties, useCallback, useId } from 'react';
import { deviceWord, type StationRow } from '../../api';
import { goTo } from '../../shell/useScreenNav';
import { Panel, useReducedMotion } from '../../theme';
import { songLines } from '../last10/lines';
import { Slip } from '../last10/slip';
import { useTunedOnAir } from '../tuning';
import './keys.css';
import { StationKey } from './StationKey';

/** Where Last 10 of one station lives (#74). */
export const last10Hash = (slot: number) => `#/last10/${slot}`;

/** The paper that is out of the key, or one that pops out of it now, is the sheet that opens. */
function openLast10(st: StationRow, slip?: Slip) {
  slip?.send();
  goTo(last10Hash(st.slot));
}

/**
 * Tells the scroll-in effect (keys.css) how tall the tray is: as at the last scroll, or taller. A
 * tray that only gets shorter, because the strip opens, leaves the figure alone, so no key moves.
 */
function watchFoot(grid: HTMLUListElement) {
  let seen = 0;
  const see = () => {
    seen = grid.clientHeight;
    if (seen) grid.style.setProperty('--keys-seen', `${seen}px`);
  };
  // A taller tray has keys in view that the old figure would still hold back.
  const grown = () => {
    if (grid.clientHeight > seen) see();
  };
  see();
  // One row (a phone on its side, or a low window): a mouse's wheel slides it too.
  const wheel = (event: WheelEvent) => {
    if (grid.scrollHeight > grid.clientHeight + 1) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) grid.scrollLeft += event.deltaY;
  };
  grid.addEventListener('wheel', wheel, { passive: true });
  grid.addEventListener('scroll', see, { passive: true });
  const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(grown);
  sizes?.observe(grid);
  return () => {
    grid.removeEventListener('wheel', wheel);
    grid.removeEventListener('scroll', see);
    sizes?.disconnect();
  };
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
  const hintId = useId();
  const gridRef = useCallback(
    (grid: HTMLUListElement | null) => (grid ? watchFoot(grid) : undefined),
    [],
  );
  const slipFor = (st: StationRow, key: HTMLElement) =>
    new Slip(key, st.slot, songLines(st, onAir.history[st.slot]?.data?.entries));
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
          : `No stream to play for ${st.name} on this ${deviceWord()}`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  return (
    <Panel
      // A new box when the first keys come, much as the strip is, so that its foot is in its place at
      // once and slides only when the strip does (keys.css). Not `ready`: that is true without any
      // key when the first ask fails.
      key={stations.length ? 'keys' : 'empty'}
      tone="tray"
      as="section"
      className="keys-tray"
      aria-label="Stations"
      style={{ '--keys-count': stations.length } as CSSProperties}
    >
      <span id={hintId} className="visually-hidden">
        Press and hold, or press Shift and Enter, to see its last 10 songs.
      </span>
      <ul
        ref={gridRef}
        className="keys-grid"
        data-scroll-in={reduced ? 'false' : 'true'}
        data-busy={mode === 'house' && switching ? 'true' : undefined}
      >
        {stations.map((st) => (
          <li key={st.slot} className="keys-cell">
            <StationKey
              station={st}
              onTune={tuneTo}
              slipFor={slipFor}
              onMeant={(meant) => void actions.loadHistory(meant.slot)}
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
