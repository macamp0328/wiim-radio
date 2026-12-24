// The bench's sheet of faces (#195): every head large and at its size on the map.
import { type Station, sampleSet } from '../../../api';
import { christmas, listening } from '../../map/samples';
import { StationFace } from './StationFace';

/**
 * Stations nobody has drawn, which wear the creature: the lineup's own are all drawn, so these are
 * some it does not have, each with the look of one it does.
 */
const newcomers = (): Station[] =>
  ['KDVS 90.3', 'WPRB 103.3', 'KFJC 89.7', 'XRAY 91.1'].map((name, i) => ({
    ...(sampleSet('house').now.stations[i * 3] as Station),
    name,
    city: 'Not in the lineup',
  }));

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
