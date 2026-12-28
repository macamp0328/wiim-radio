// What the strip wears while a station is tuned in: the words, a dial with a pip for every station,
// and a needle that leaves the old one and hunts its way onto the new one. All of it is a picture:
// the strip and the ON AIR light already say "Tuning in" in their own polite live regions.
//
// The dial is an FM dial, 88 to 108 MHz: each pip and the needle sit at the station's own frequency
// (`look.frequency`, a station trait; never read out of a name). A server that does not send it
// gets the plain dial with the pips evenly spaced, and no numbers that would claim a place.
import { type CSSProperties, useRef, useState } from 'react';
import { deviceWord, type StationRow } from '../../api';
import { stationStyle } from '../../theme';
import { useTunedOnAir } from './useTuning';

/** How long the needle takes to get there and settle (--dur-needle). No longer than the shortest tuning. */
export const NEEDLE_S = 1.2;
/** The curve of the first run (tune-needle in tuning.css). `timeAt` counts on its ends lying flat: 0 and 1. */
export const RUN_CURVE = [0.5, 0, 0.3, 1] as const;

/** The FM band the dial shows, in MHz, and the numbers printed under it. */
export const DIAL_LOW = 88;
export const DIAL_HIGH = 108;
export const DIAL_MARKS = [88, 92, 96, 100, 104, 108];

/** How close two pips may be, in percent of the dial, before one of them stands off the line. */
export const PIP_ROOM = 4;
/** The most rows the pips of a crowded stretch take: the line, one up, one down, and again. */
const ROWS = [0, -1, 1, -2, 2];

/** A station's frequency, or null where the server sends none. */
function frequencyOf(station: StationRow | undefined): number | null {
  const mhz = station?.look?.frequency;
  return typeof mhz === 'number' && Number.isFinite(mhz) ? mhz : null;
}

/** Where a frequency sits on the FM dial, in percent. Off the band, it sits at the end. */
export function dialAt(mhz: number): number {
  const at = ((mhz - DIAL_LOW) / (DIAL_HIGH - DIAL_LOW)) * 100;
  return Math.round(Math.min(100, Math.max(0, at)) * 1000) / 1000;
}

/**
 * Which row each pip stands in, for pips at `places` (percent): 0 is the line, -1 one above it, 1
 * one below. Pips closer than PIP_ROOM take different rows, so that stations that share a
 * frequency still show one pip each, at their true place along the dial.
 */
export function rows(places: readonly number[]): number[] {
  const out = places.map(() => 0);
  /** Where the last pip of each row is. */
  const last = ROWS.map(() => Number.NEGATIVE_INFINITY);
  const order = places.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x || a.i - b.i);
  for (const { x, i } of order) {
    let row = last.findIndex((at) => x - at >= PIP_ROOM);
    // More than the rows can part: the one whose last pip is farthest behind.
    if (row < 0) row = last.indexOf(Math.min(...last));
    last[row] = x;
    out[i] = ROWS[row] ?? 0;
  }
  return out;
}

/** Where pip `i` of `count` sits along a dial with no frequencies, in percent. */
export function pipAt(i: number, count: number): number {
  return count > 1 ? (i / (count - 1)) * 100 : 50;
}

/**
 * How far the needle swings past `to` on its way from `from`, in percent: a bit beyond, but never
 * off the dial.
 */
export function overshoot(from: number, to: number): number {
  return to >= from ? Math.min(10, 102 - to) : -Math.min(10, to + 2);
}

/** The share of its time the needle's first run has used when it has covered `part` of its way. */
function timeAt(part: number): number {
  let lo = 0;
  let hi = 1;
  const [x1, , x2] = RUN_CURVE;
  // Find the curve's parameter for this distance.
  for (let k = 0; k < 20; k++) {
    const s = (lo + hi) / 2;
    if (3 * (1 - s) * s * s + s * s * s < part) lo = s;
    else hi = s;
  }
  const s = (lo + hi) / 2;
  return 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s;
}

/** Where the needle is at this moment, in percent of the dial, and how far it leans. */
function needleNow(run: HTMLElement | null): { at: number; lean: string } | null {
  const track = run?.parentElement?.querySelector('.tune-track')?.getBoundingClientRect();
  const needle = run?.querySelector('.tune-needle');
  if (!run || !needle || !track?.width) return null;
  const at = ((run.getBoundingClientRect().left - track.left) / track.width) * 100;
  const lean = getComputedStyle(needle).rotate;
  return { at, lean: lean.endsWith('deg') ? lean : '0deg' };
}

export function TuningSweep() {
  const { onAir, tuning } = useTunedOnAir();
  // A second switch while the needle is under way: it turns round from where it is, not from a
  // station it never reached. Read as the new run is drawn, while the old needle is still there.
  const needle = useRef<HTMLDivElement>(null);
  const [began, setBegan] = useState<{
    run: number;
    from: ReturnType<typeof needleNow>;
  }>({ run: tuning.run, from: null });
  if (began.run !== tuning.run)
    setBegan({ run: tuning.run, from: tuning.motion ? needleNow(needle.current) : null });
  const { stations } = onAir;
  const at = stations.findIndex((s) => s.slot === tuning.slot);
  const station = stations[at];
  if (tuning.phase === 'idle' || !station) return null;

  // An FM dial where the station being tuned has a frequency; else the pips in the tray's order.
  const fm = frequencyOf(station) !== null;
  const places = stations.map((s, i) => {
    const mhz = frequencyOf(s);
    if (!fm) return pipAt(i, stations.length);
    return mhz === null ? null : dialAt(mhz);
  });
  const shown = stations.flatMap((s, i) => {
    const x = places[i];
    return typeof x === 'number' ? [{ s, x }] : [];
  });
  const stand = fm ? rows(shown.map((pip) => pip.x)) : shown.map(() => 0);

  const before = stations.findIndex((s) => s.slot === tuning.from);
  // With nothing on, or a station that has no place on the dial, it starts off the left end.
  const from = began.from?.at ?? places[before] ?? -2;
  const to = places[at] ?? 50;
  const over = overshoot(from, to);
  const lean = to >= from ? 1 : -1;

  /** A pip the needle passes on its way hops as it goes by. */
  const hopDelay = (x: number): number | null => {
    const part = (x - from) / (to + over - from);
    if (!(part > 0.02 && part < 1) || (x - from) * (to - x) <= 0) return null;
    // The first run is from 7% to 55% of the needle's time.
    return Math.max(0, NEEDLE_S * (0.07 + 0.48 * timeAt(part)) - 0.04);
  };

  return (
    // A second switch keeps the card: only its words change, and what moves on the dial starts again.
    <div
      className="tune"
      aria-hidden="true"
      data-phase={tuning.phase}
      data-still={tuning.motion ? 'false' : 'true'}
      style={stationStyle(station.look)}
    >
      <div className="tune-card">
        <div className="tune-head">
          <span className="tune-lead">
            {tuning.house
              ? 'Tuning the house to'
              : onAir.place === 'tv'
                ? 'Tuning your TV to'
                : `Tuning this ${deviceWord()} to`}
          </span>
          <b className="tune-name">{station.name}</b>
          <span className="tune-city">{station.city}</span>
        </div>
        <div className="tune-dial" data-dial={fm ? 'fm' : 'even'}>
          <div className="tune-track">
            {shown.map(({ s, x }, i) => {
              const hop = s.slot === station.slot ? null : hopDelay(x);
              return (
                <i
                  key={s.slot}
                  className="tune-pip"
                  data-target={s.slot === station.slot ? 'true' : undefined}
                  // Two names for one hop: another name is what starts it again.
                  data-hop={hop === null ? undefined : tuning.run % 2 ? 'odd' : 'even'}
                  data-row={stand[i] ?? 0}
                  style={
                    {
                      ...stationStyle(s.look),
                      left: `${x}%`,
                      '--row': stand[i] ?? 0,
                      ...(hop === null ? {} : { '--hop-delay': `${hop.toFixed(2)}s` }),
                    } as CSSProperties
                  }
                />
              );
            })}
          </div>
          <div
            key={tuning.run}
            ref={needle}
            className="tune-run"
            data-from={from}
            data-to={to}
            style={
              {
                '--from': `${from}%`,
                '--to': `${to}%`,
                '--over': `${over}%`,
                '--lean': lean,
                ...(began.from ? { '--leaning': began.from.lean } : {}),
              } as CSSProperties
            }
          >
            <i className="tune-needle" />
          </div>
          {fm ? (
            <div className="tune-scale">
              {DIAL_MARKS.map((mhz) => (
                <span key={mhz} className="tune-mark" style={{ left: `${dialAt(mhz)}%` }}>
                  {mhz}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="tune-foot">
          {tuning.house ? 'Gathering the streamers ...' : 'Opening the stream ...'}
        </div>
      </div>
      {tuning.phase === 'locking' && tuning.motion ? <i className="tune-wash" /> : null}
    </div>
  );
}
