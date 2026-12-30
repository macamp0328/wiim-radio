// The stations, and why these (#572): the wall of every station on the deck, each with its own colour, a
// line to choose by, a key that plays it, and the story we have, which comes out from under its name.
// Not a directory: nothing to search, nothing to filter, and no logos. Only a key plays anything.
import { deviceWord, LOCAL_SLOT, type StationRow, UNREACHABLE, UNREACHABLE_HOUSE } from '../../api';
import { useTunedOnAir } from '../tuning';
import { Row } from './Row';
import './stations.css';
import { wallOf } from './wall';
import { GROUPED, GROUPS, introduction, LOCAL } from './words';

const EVERY = GROUPS.flatMap((group) => group.stations);

export default function Stations({
  grouped = GROUPED,
  out,
}: {
  grouped?: boolean;
  /** For the bench: this station's story is out from the start. */
  out?: string;
} = {}) {
  const { onAir } = useTunedOnAir();
  const { stations, mode, switching, actions, ready, connection, publicSite } = onAir;
  const busy = mode === 'house' && switching !== null;

  // The same rules and words as the station keys on the deck: one switch at a time, and say why not.
  const play = (st: StationRow) => {
    if (busy) {
      if (switching?.slot !== st.slot) actions.toast(`Switching to ${switching?.name}`, 'warn');
      return;
    }
    if (!st.canPlay) {
      actions.toast(
        mode === 'house'
          ? 'The speakers are off or not answering'
          : `No stream to play for ${st.name} on this ${deviceWord()}`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  // Until the lineup is here, what depends on it is not said, but its room is kept: the page fills in
  // without moving.
  const names = stations.map((st) => st.name);
  const always = introduction([], publicSite);
  const whole = introduction(names.length ? names : EVERY, publicSite);
  return (
    <div className="stations">
      <div className="stations-intro">
        {always.map((words, i) => (
          <p key={words}>
            {words}
            <span className={names.length ? undefined : 'is-unsaid'}>
              {whole[i]?.slice(words.length)}
            </span>
          </p>
        ))}
      </div>
      {stations.length ? null : (
        <p aria-live="polite">
          {ready && connection === 'down'
            ? publicSite
              ? UNREACHABLE
              : UNREACHABLE_HOUSE
            : 'Looking for the stations...'}
        </p>
      )}
      {wallOf(stations, grouped).map((group) => (
        <section key={group.title} className="stations-group">
          {group.title === null ? null : <h3 className="stations-mood">{group.title}</h3>}
          <ul>
            {group.stations.map((st) => (
              <Row
                key={st.name}
                station={st}
                level={group.title === null ? 3 : 4}
                faded={!st.canPlay && !st.playing && !st.tuning && !busy}
                onPlay={play}
                out={st.name === out}
              />
            ))}
          </ul>
        </section>
      ))}
      {stations.some((st) => st.slot === LOCAL_SLOT) ? (
        <p className="stations-local">{LOCAL}</p>
      ) : null}
    </div>
  );
}
