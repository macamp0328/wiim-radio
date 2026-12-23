// The bench's sheet of faces (#195): every head large and at its size on the map.
import { type Station, sampleSet } from '../../../api';
import { christmas, listening } from '../../map/samples';
import { headFor } from './heads';
import { StationFace } from './StationFace';

/** The stations nobody has drawn, which wear the creature. */
const newcomers = (): Station[] =>
  sampleSet('house').now.stations.filter((st) => headFor(st).id === 'creature');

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
