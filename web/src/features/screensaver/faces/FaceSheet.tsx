// The bench's sheet of faces (#195): every head large and at its size on the map.
import { type StationRow, sampleSet } from '../../../api';
import { christmas, listening } from '../../map/samples';
import { StationFace } from './StationFace';

/** Stations nobody has drawn, to show the creature: name, city, hue, light, period, dial, place. */
const NEWCOMERS = [
  ['WFMU', 'Jersey City', 73, 'beat', 1.5, 91.1, 40.72, -74.05],
  ['WXYC', 'Chapel Hill', 108, 'shimmer', 3.4, 89.3, 35.91, -79.05],
  ['KXLU', 'Los Angeles', 146, 'beat', 1.7, 88.9, 33.97, -118.42],
  ['WMSE', 'Milwaukee', 180, 'beat', 2.2, 91.7, 43.04, -87.91],
  ['WKCR', 'New York', 210, 'swing', 2.5, 89.9, 40.81, -73.96],
  ['WNXP', 'Nashville', 243, 'breathe', 3, 91.1, 36.16, -86.78],
  ['KCRW FM', 'Santa Monica', 278, 'shimmer', 4.6, 89.9, 34.02, -118.49],
  ['WFMT', 'Chicago', 310, 'swell', 6, 98.7, 41.88, -87.63],
] as const;

function newcomers(): StationRow[] {
  const like = sampleSet('house').now.stations[0] as StationRow;
  return NEWCOMERS.map(([name, city, hue, kind, period, frequency, lat, lon], i) => ({
    ...like,
    slot: i + 20,
    name,
    city,
    badges: [],
    look: {
      ...(like.look as NonNullable<StationRow['look']>),
      hue,
      pulse: { kind, period },
      frequency,
      lat,
      lon,
    },
  }));
}

export function FaceSheet({
  singing = false,
  hats = false,
  newcomers: fresh = false,
}: {
  singing?: boolean;
  hats?: boolean;
  newcomers?: boolean;
}) {
  const set = hats ? listening(christmas()) : sampleSet('house');
  const stations = fresh ? newcomers() : set.now.stations;
  return (
    <ul className="face-sheet">
      {stations.map((st) => (
        <li key={st.slot}>
          <StationFace station={st} singing={singing} still={false} />
          <span className="face-small">
            <StationFace station={st} singing={singing} still={false} />
          </span>
          <b>{st.name}</b>
          <span>{st.city}</span>
          {hats && st.listeners ? <span>{st.listeners} listening</span> : null}
        </li>
      ))}
    </ul>
  );
}
