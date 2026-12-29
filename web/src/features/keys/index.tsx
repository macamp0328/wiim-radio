import { type CSSProperties, useCallback, useId, useLayoutEffect, useRef } from 'react';
import { deviceWord, LOCAL_SLOT, type StationRow } from '../../api';
import { goTo } from '../../shell/useScreenNav';
import { Panel, useReducedMotion } from '../../theme';
import { songLines } from '../last10/lines';
import { Slip } from '../last10/slip';
import { useTunedOnAir } from '../tuning';
import { cellAt, turnTo, watchDial } from './dial';
import './keys.css';
import { StationKey } from './StationKey';
import { type KeySize, useKeySize } from './size';
import { noteScroll } from './tray';

export { SizeRow } from './SizeRow';

/** Where Last 10 of one station lives (#74). */
export const last10Hash = (slot: number) => `#/last10/${slot}`;

/** The paper that is out of the key, or one that pops out of it now, is the sheet that opens. */
function openLast10(st: StationRow, slip?: Slip) {
  // Its list lies open beside the deck already: the paper is out, so this slip goes back in.
  if (window.location.hash === last10Hash(st.slot)) slip?.drop();
  else slip?.send();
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
  // The dial turns by its own rule (dial.ts).
  const wheel = (event: WheelEvent) => {
    if (grid.scrollHeight > grid.clientHeight + 1 || grid.closest('[data-dial]')) return;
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
 * The tray of station keys. Big (#346): one to a row on a dial, the one in the middle the largest.
 * Small: three to a row, one deep key per station, scrolling inside the deck
 * (no rail; the row peeking in at the bottom is the hint). Tap tunes, long press or Shift+Enter
 * shows that station's last songs.
 */
export default function Keys({ size }: { size?: KeySize }) {
  const { onAir, tuning } = useTunedOnAir();
  const { stations, mode, switching, actions } = onAir;
  // The tuning-in show (#81) on the one key it is about. Nothing under "reduce motion".
  const tune =
    tuning.motion && tuning.phase !== 'idle' && tuning.phase !== 'failing'
      ? tuning.phase
      : undefined;
  const reduced = useReducedMotion();
  const hintId = useId();
  // The bench holds the size still; on the page it is the device's own choice.
  const chosen = useKeySize();
  const big = (size ?? chosen) === 'big';
  // Under "reduce motion" the big keys are a plain list.
  const dial = big && !reduced;
  const grid = useRef<HTMLUListElement | null>(null);
  /** The station the tray stands at, so that the other size opens at it. */
  const seen = useRef(0);
  const gridRef = useCallback((el: HTMLUListElement | null) => {
    grid.current = el;
    if (!el) return;
    const see = (event: Event) => {
      noteScroll(el, event.timeStamp);
      seen.current = cellAt(el);
    };
    el.addEventListener('scroll', see, { passive: true });
    const done = watchFoot(el);
    return () => {
      el.removeEventListener('scroll', see);
      done();
    };
  }, []);

  const any = stations.length > 0;
  // The local station's key (#38) has a row of its own at the foot, so the rows count it apart.
  const foot = stations.some((st) => st.slot === LOCAL_SLOT) ? 1 : 0;
  const live = stations.findIndex((st) => st.playing || st.tuning);
  const liveNow = useRef(live);
  liveNow.current = live;
  const was = useRef(big);
  // The dial opens at the station that plays. Changing size keeps the place in the list. Nothing that
  // starts or stops turns it after that: only a hand does.
  useLayoutEffect(() => {
    const el = grid.current;
    const changed = was.current !== big;
    was.current = big;
    if (!el || !any || !(big || changed)) return;
    turnTo(el, liveNow.current >= 0 ? liveNow.current : seen.current);
  }, [big, any]);
  useLayoutEffect(
    () => (dial && any && grid.current ? watchDial(grid.current) : undefined),
    [dial, any],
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
      data-size={big ? 'big' : 'small'}
      data-dial={dial ? 'true' : undefined}
      aria-label="Stations"
      style={{ '--keys-count': stations.length - foot, '--keys-foot': foot } as CSSProperties}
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
          <li
            key={st.slot}
            className={st.slot === LOCAL_SLOT ? 'keys-cell keys-local' : 'keys-cell'}
          >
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
      {dial ? <i className="keys-needle" aria-hidden="true" /> : null}
    </Panel>
  );
}
