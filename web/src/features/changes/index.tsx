// What changed (#573): a short change log for a listener, not CHANGELOG.md. The words are in words.ts, the list in
// entries.json, which the release feeds.
import { useEffect } from 'react';
import { useOnAir } from '../../api';
import { Panel } from '../../theme';
import './changes.css';
import { byDay, CHANGES, type Change } from './entries';
import { noteSeen } from './seen';
import { dayWords, INTRO, LOG, NONE, versionLine } from './words';

export { ChangesRow } from './ChangesRow';

export default function Changes({ changes = CHANGES }: { changes?: readonly Change[] }) {
  const { build, actions } = useOnAir();
  useEffect(() => {
    noteSeen();
    void actions.loadBuild();
  }, [actions]);

  return (
    <div className="changes">
      <p className="changes-intro">
        {INTRO.before}
        {/* In a tab of its own: leaving this one would stop the radio. */}
        <a href={LOG} target="_blank" rel="noopener">
          {INTRO.link}
        </a>
        {INTRO.after}
      </p>
      {/* Its line is held from the start, so that nothing moves when it comes. */}
      <p className="changes-version">{versionLine(build.data)}</p>
      {changes.length ? null : <p>{NONE}</p>}
      {byDay(changes).map((day) => (
        <Panel className="changes-day" key={day.date} aria-label={dayWords(day.date)}>
          <h3 className="changes-date">
            <time dateTime={day.date}>{dayWords(day.date)}</time>
          </h3>
          <ul className="changes-list">
            {day.changes.map((change) => (
              <li key={`${change.version} ${change.title}`}>
                <h4>{change.title}</h4>
                <p>{change.lines.join(' ')}</p>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
