import type { CSSProperties } from 'react';
import { useOnAir } from '../../api';
import { stationStyle, useReducedMotion } from '../../theme';
import './light.css';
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

/** What a station with no look of its own glows: a plain on-air orange. */
const FALLBACK_LOOK = { hue: 40, lightness: 0.74 };

/**
 * The ON AIR sign. A status, not a control (a polite live region; it has no `role="status"` because the page's one toast owns that role): it glows in the playing station's colour and pulses
 * its own pulse while something plays where the page is pointed, flickers while one is tuned, and
 * is dark otherwise. Screen readers hear "On air: <station>", "Tuning in: <station>" or "Off air"
 * once per change: the words only change when the state or the station does, never on a poll.
 */
export default function Light({ warming, still }: LightProps) {
  const reduced = useReducedMotion();
  const { state, station, say } = readLight(useOnAir(), warming);
  const pulse = state === 'lit' ? pulseOf(station) : null;
  const look = station?.look ?? (state === 'dark' ? null : FALLBACK_LOOK);
  const style = {
    ...stationStyle(look),
    ...(pulse ? { '--light-period': `${pulse.period}s` } : {}),
  } as CSSProperties;

  return (
    <div
      className="light"
      aria-live="polite"
      aria-atomic="true"
      data-state={state}
      data-still={(still ?? reduced) ? 'true' : 'false'}
      style={style}
    >
      <div className="light-sign" aria-hidden="true">
        <i className="light-tube" data-pulse={pulse?.kind} />
        <span className="light-letters">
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
