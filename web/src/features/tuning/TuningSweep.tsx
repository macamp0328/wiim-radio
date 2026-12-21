// What the strip wears while a station is tuned in: the words, a dial with a pip for every station,
// and a needle that leaves the old one and hunts its way onto the new one. All of it is a picture:
// the strip and the ON AIR light already say "Tuning in" in their own polite live regions.
import type { CSSProperties } from 'react';
import { stationStyle } from '../../theme';
import { useTunedOnAir } from './useTuning';

/** How long the needle takes to get there and settle. No longer than the shortest tuning. */
const NEEDLE_S = 1.2;

/** Where pip `i` of `count` sits along the dial, in percent. */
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
  // The run is cubic-bezier(.5, 0, .3, 1): find the curve's parameter for this distance.
  for (let k = 0; k < 20; k++) {
    const s = (lo + hi) / 2;
    if (3 * (1 - s) * s * s + s * s * s < part) lo = s;
    else hi = s;
  }
  const s = (lo + hi) / 2;
  return 3 * (1 - s) * (1 - s) * s * 0.5 + 3 * (1 - s) * s * s * 0.3 + s * s * s;
}

export function TuningSweep() {
  const { onAir, tuning } = useTunedOnAir();
  const { stations } = onAir;
  const at = stations.findIndex((s) => s.slot === tuning.slot);
  const station = stations[at];
  if (tuning.phase === 'idle' || !station) return null;

  const before = stations.findIndex((s) => s.slot === tuning.from);
  const from = before < 0 ? -2 : pipAt(before, stations.length);
  const to = pipAt(at, stations.length);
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
    <div
      // A second switch starts the whole picture again.
      key={tuning.run}
      className="tune"
      aria-hidden="true"
      data-phase={tuning.phase}
      data-still={tuning.motion ? 'false' : 'true'}
      style={stationStyle(station.look)}
    >
      <div className="tune-card">
        <div className="tune-head">
          <span className="tune-lead">
            {tuning.house ? 'Tuning the house to' : 'Tuning this phone to'}
          </span>
          <b className="tune-name">{station.name}</b>
          <span className="tune-city">{station.city}</span>
        </div>
        <div className="tune-dial">
          <div className="tune-track">
            {stations.map((s, i) => {
              const x = pipAt(i, stations.length);
              const hop = s.slot === station.slot ? null : hopDelay(x);
              return (
                <i
                  key={s.slot}
                  className="tune-pip"
                  data-target={s.slot === station.slot ? 'true' : undefined}
                  data-hop={hop === null ? undefined : 'true'}
                  style={
                    {
                      ...stationStyle(s.look),
                      left: `${x}%`,
                      ...(hop === null ? {} : { '--hop-delay': `${hop.toFixed(2)}s` }),
                    } as CSSProperties
                  }
                />
              );
            })}
          </div>
          <div
            className="tune-run"
            data-from={from}
            data-to={to}
            style={
              {
                '--from': `${from}%`,
                '--to': `${to}%`,
                '--over': `${over}%`,
                '--lean': lean,
              } as CSSProperties
            }
          >
            <i className="tune-needle" />
          </div>
        </div>
        <div className="tune-foot">
          {tuning.house ? 'Gathering the streamers ...' : 'Opening the stream ...'}
        </div>
      </div>
      {tuning.phase === 'locking' && tuning.motion ? <i className="tune-wash" /> : null}
    </div>
  );
}
