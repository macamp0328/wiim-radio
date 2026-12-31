import { type CSSProperties, Fragment, useRef } from 'react';
import { type StationLook, stationStyle, useReducedMotion } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import { useCarryOn, useCatchingUp, useTunedOnAir } from '../tuning';
import './light.css';
import { moves } from './moves';
import { pulseOf, readLight } from './state';

export type { LightReading, LightState } from './state';
export { readLight } from './state';

export interface LightProps {
  /**
   * Force warming up (`true`), or never warming (`false`). Left out, the data layer decides: a
   * switch or a start underway is warming. The full tuning-in show (#81) drives this.
   */
  warming?: boolean;
  /** Hold the sign still (lit, half-warm or dark, nothing moving). Default: follow "reduce motion". */
  still?: boolean;
}

/** `--dur-out`, and what the tuning-in keyframes move. */
export const OUT_MS = 700;
const WARMING = {
  '.light-tube': ['opacity'],
  '.light-letters > span': ['color', 'transform'],
};

/** What a station with no look of its own glows: a plain on-air orange. */
const FALLBACK_LOOK = { hue: 40, lightness: 0.74 };

/**
 * The ON AIR sign. A status, not a control (a polite live region; it has no `role="status"` because the page's one toast owns that role): it glows in the playing station's colour and pulses
 * its own pulse while something plays where the page is pointed, flickers while one is tuned, and
 * is dark otherwise, a paused phone included. Screen readers hear "On air: <station>",
 * "Tuning in: <station>", "Paused: <station>" or "Off air" once per change: the words only change when the state or the station does, never on a poll.
 *
 * A tap on it is for fun (#189): two taps on a microphone (theme/sounds), and it moves with them. It
 * does nothing else: what is playing is not touched, nothing on the page needs it, it is no button
 * to a screen reader or the keyboard, and it says nothing. The screensaver draws the same sign, and
 * there a tap only goes back: no sound, no jolt.
 */
export default function Light({ warming, still }: LightProps) {
  const reduced = useReducedMotion();
  const { onAir, tuning } = useTunedOnAir();
  const { state, station, say } = readLight(onAir, warming);
  // The tuning-in show (#81): its keyframes are in features/tuning.
  // One that did not land just goes dark, or back.
  const tune = tuning.phase === 'idle' || tuning.phase === 'failing' ? undefined : tuning.phase;
  const pulse = state === 'lit' ? pulseOf(station) : null;
  const faint = useCatchingUp() && state === 'lit';
  // Going dark it keeps the colour it had: a light dims in its own colour, it does not turn grey first.
  const shone = useRef<StationLook | null>(null);
  if (state !== 'dark') shone.current = station?.look ?? FALLBACK_LOOK;
  const look = shone.current;
  const style = {
    ...stationStyle(look),
    ...(pulse ? { '--light-period': `${pulse.period}s` } : {}),
  } as CSSProperties;
  const held = still ?? reduced;
  const box = useRef<HTMLDivElement>(null);
  const letters = useRef<HTMLSpanElement>(null);
  // Stopped half warm, it goes out from there. (The lock is a jolt, and is meant to be.)
  useCarryOn(box, held ? undefined : tune, tune ? 0 : OUT_MS, WARMING);
  const answer = () => {
    // The tap goes on up to the screensaver, which leaves; its first touch does nothing else.
    if (box.current?.closest('.saver[data-covering]')) return;
    const hits = playSound('air');
    if (held) return;
    const { box: jolt, ink, ms } = moves(hits);
    box.current?.animate?.(jolt, ms);
    letters.current?.animate?.(ink, ms);
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: not a control, only a toy for a finger
    // biome-ignore lint/a11y/noStaticElementInteractions: see the line above
    <div
      ref={box}
      onClick={answer}
      onPointerDown={readySound}
      className="light"
      aria-live="polite"
      aria-atomic="true"
      data-state={state}
      data-still={held ? 'true' : 'false'}
      data-tune={tune}
      data-faint={faint || undefined}
      style={style}
    >
      {tune ? (
        // With the sign: a second switch starts its spill again too.
        <Fragment key={`glow ${tuning.run}`}>
          <i className="tune-spill" aria-hidden="true" />
          <i className="tune-rays" aria-hidden="true" />
        </Fragment>
      ) : null}
      {/* A second switch warms the sign again from cold. */}
      <div key={`sign ${tuning.run}`} className="light-sign" aria-hidden="true">
        <i className="light-tube" data-pulse={pulse?.kind} />
        <i className="light-glow" data-pulse={pulse?.kind} />
        <span className="light-letters" ref={letters}>
          <span>O</span>
          <span>N</span>
          <span className="light-gap" />
          <span>A</span>
          <span>I</span>
          <span>R</span>
        </span>
      </div>
      <span className="visually-hidden">{say}</span>
    </div>
  );
}
