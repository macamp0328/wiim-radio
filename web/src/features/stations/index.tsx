// The stations, and why these (#572): the wall of every station on the deck, each with its own colour, a
// line to choose by, a key that plays it, and the story we have, which comes out from under its name.
// Not a directory: nothing to search, nothing to filter, and no logos. Only a key plays anything.
import { useRef, useState } from 'react';
import { deviceWord, LOCAL_SLOT, type StationRow, UNREACHABLE, UNREACHABLE_HOUSE } from '../../api';
import { Key, useReducedMotion } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import { useTunedOnAir } from '../tuning';
import { Row } from './Row';
import './stations.css';
import { useSorted } from './useSorted';
import { wallOf } from './wall';
import { GROUPS, introduction, LOCAL, SORT } from './words';

const EVERY = GROUPS.flatMap((group) => group.stations);

export default function Stations({
  grouped = false,
  out,
}: {
  /** For the bench: sorted by mood from the start. A visit always starts in the deck's order (Miles). */
  grouped?: boolean;
  /** For the bench: this station's story is out from the start. */
  out?: string;
} = {}) {
  const { onAir } = useTunedOnAir();
  const { stations, mode, switching, actions, ready, connection, publicSite } = onAir;
  const [byMood, setByMood] = useState(grouped);
  const wall = useRef<HTMLUListElement>(null);
  const beforeSort = useSorted(wall, byMood, useReducedMotion());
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
      <Key
        className="stations-sort"
        latched={byMood}
        onPointerDown={readySound}
        onClick={() => {
          playSound('key');
          beforeSort();
          setByMood(!byMood);
        }}
      >
        {SORT}
      </Key>
      {stations.length ? null : (
        <p aria-live="polite">
          {ready && connection === 'down'
            ? publicSite
              ? UNREACHABLE
              : UNREACHABLE_HOUSE
            : 'Looking for the stations...'}
        </p>
      )}
      {/* One list, sorted either way, so that a row stays the same row and a story that is out stays out. */}
      <ul className="stations-wall" ref={wall}>
        {wallOf(stations, byMood).flatMap(({ title, stations: these }) => [
          title === null ? null : (
            <li key={title} role="presentation" className="stations-mood">
              <h3>{title}</h3>
            </li>
          ),
          ...these.map((st) => (
            <Row
              key={st.name}
              station={st}
              level={title === null ? 3 : 4}
              faded={!st.canPlay && !st.playing && !st.tuning && !busy}
              onPlay={play}
              out={st.name === out}
            />
          )),
        ])}
      </ul>
      {stations.some((st) => st.slot === LOCAL_SLOT) ? (
        <p className="stations-local">{LOCAL}</p>
      ) : null}
    </div>
  );
}
