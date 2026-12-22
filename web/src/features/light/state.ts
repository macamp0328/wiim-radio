import type { OnAir, StationRow } from '../../api';

/** What the sign is doing: lit, warming up (a station is being tuned) or dark. */
export type LightState = 'lit' | 'warming' | 'dark';

/** The pulse kinds the sign draws (docs/design/tokens.md, "Motion"). Anything else holds steady. */
export const PULSE_KINDS = ['breathe', 'beat', 'swing', 'swell', 'shimmer'] as const;
export type PulseKind = (typeof PULSE_KINDS)[number];

export interface LightReading {
  state: LightState;
  /** The station whose colour and pulse the sign wears: the one playing, or the one being tuned. */
  station: StationRow | null;
  /**
   * The words a screen reader hears: "On air: KEXP 90.3", "Tuning in: WYEP 91.3",
   * "Paused: KEXP 90.3" or "Off air".
   */
  say: string;
}

/** The part of the data layer's answer the sign reads. */
export type LightInput = Pick<
  OnAir,
  'playing' | 'stations' | 'switching' | 'starting' | 'mode' | 'leader' | 'phone'
>;

/**
 * Which state the sign shows, from the data layer.
 *
 * - **Lit** when something plays where the page is pointed: the house in House mode, this phone in
 *   This phone mode (the data layer's `playing` is already that).
 * - **Warming** while a switch or a start is underway: a station being tuned, a house switch the
 *   server reports, the leader loading a stream, or this phone's stream loading.
 * - **Dark** otherwise, a stream paused on this phone included: its station is kept (its key stays
 *   latched) but nothing is sounding, so the words say "Paused" and not "On air".
 *
 * `warming` forces the answer for whoever drives the sign by hand (the tuning-in show, #81):
 * `true` is warming, `false` is never warming, and leaving it out lets the data layer decide.
 */
export function readLight(onAir: LightInput, warming?: boolean): LightReading {
  const { playing, stations, switching, starting, mode, leader, phone } = onAir;
  const tuned =
    stations.find((s) => s.tuning) ??
    (mode === 'house' && starting && leader
      ? stations.find((s) => s.slot === leader.slot)
      : undefined);
  const underway = Boolean(tuned) || (mode === 'house' && (switching !== null || starting));
  const isWarming = warming ?? underway;

  if (isWarming) {
    const station = tuned ?? playing;
    const name = station?.name ?? (mode === 'house' ? switching?.name : undefined);
    return { state: 'warming', station, say: name ? `Tuning in: ${name}` : 'Tuning in' };
  }
  if (playing && mode === 'phone' && phone.status === 'paused') {
    return { state: 'dark', station: null, say: `Paused: ${playing.name}` };
  }
  if (playing) return { state: 'lit', station: playing, say: `On air: ${playing.name}` };
  return { state: 'dark', station: null, say: 'Off air' };
}

/** The pulse a station's look asks for, or null for `steady`, an unknown kind or no period. */
export function pulseOf(station: StationRow | null): { kind: PulseKind; period: number } | null {
  const pulse = station?.look?.pulse;
  if (!pulse || !PULSE_KINDS.includes(pulse.kind as PulseKind)) return null;
  const period = pulse.period;
  if (typeof period !== 'number' || !Number.isFinite(period) || period <= 0) return null;
  return { kind: pulse.kind as PulseKind, period };
}
