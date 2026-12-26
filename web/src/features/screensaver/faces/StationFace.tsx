// A station's face on the screensaver (#195): its own head, and its Santa hat while it has one.
// The head and the hat are one body, so the hat goes with the dance.
import { useId } from 'react';
import { type StationRow, wearsTree } from '../../../api';
import { hatLook, SantaHat } from '../../map/SantaHat';
import './faces.css';
import { headFor } from './heads';

export function StationFace({
  station,
  singing,
  still,
}: {
  station: Pick<StationRow, 'slot' | 'name' | 'look' | 'badges'>;
  singing: boolean;
  still: boolean;
}) {
  const paint = useId();
  const head = headFor(station);
  const hue = station.look?.hue ?? 75;
  // The local station's face is white, as its key is (#38).
  const stops = station.look?.white
    ? ['#fff', '#fbfbfa', '#eeedea']
    : [`oklch(0.91 0.09 ${hue})`, `oklch(0.85 0.13 ${hue})`, `oklch(0.79 0.14 ${hue})`];
  const look = wearsTree(station) ? hatLook(station.slot) : null;
  return (
    <span className="saver-face" aria-hidden="true">
      <span
        className="face-body"
        data-head={head.id}
        data-sing={singing ? 'true' : undefined}
        data-dance={singing && head.dance ? head.dance : undefined}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={paint} gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="95">
              <stop stopColor={stops[0]} />
              <stop offset="0.45" stopColor={stops[1]} />
              <stop offset="1" stopColor={stops[2]} />
            </linearGradient>
          </defs>
          {head.draw({ fill: `url(#${paint})`, hue, singing })}
        </svg>
        {look ? (
          <SantaHat
            look={look}
            x={`${head.hat.x}%`}
            y={`${head.hat.y}%`}
            width={`${head.hat.width}%`}
            tilt={head.hat.tilt}
            swing={singing && !still}
          />
        ) : null}
      </span>
    </span>
  );
}
