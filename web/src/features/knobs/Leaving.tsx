// Whoever has just been turned away steps back into the speaker, twice as fast as they came (rule 2
// of the motion rules): drawn where they stood, out of everybody's reach, until that is over.
import { useState } from 'react';
import type { StationRow } from '../../api';
import { stationStyle } from '../../theme';
import { StationFace } from '../screensaver/faces/StationFace';

export interface Stood {
  station: StationRow;
  spot: 'main' | 'left' | 'right';
}

export function useLeaving(standing: readonly Stood[]) {
  const names = standing.map((s) => s.station.name).join('\n');
  const [last, setLast] = useState({ names, standing });
  const [gone, setGone] = useState<readonly Stood[]>([]);
  // While drawing, so that no frame is without them.
  if (last.names !== names) {
    const here = new Set(standing.map((s) => s.station.name));
    const left = last.standing.filter((s) => !here.has(s.station.name));
    setLast({ names, standing });
    setGone([...gone.filter((s) => !here.has(s.station.name)), ...left]);
  } else if (standing.some((s, i) => s.spot !== last.standing[i]?.spot)) {
    setLast({ names, standing });
  }
  const forget = (name: string) => setGone((all) => all.filter((s) => s.station.name !== name));
  return { gone, forget };
}

export function Gone({ who, onGone }: { who: Stood; onGone: () => void }) {
  return (
    <span
      className="knobs-face knobs-gone"
      style={stationStyle(who.station.look)}
      data-spot={who.spot}
      aria-hidden="true"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) onGone();
      }}
    >
      <span className="knobs-head">
        <StationFace station={who.station} singing={false} still={false} />
      </span>
    </span>
  );
}
