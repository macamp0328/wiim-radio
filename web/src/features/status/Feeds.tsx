import { useId, useState } from 'react';
import { type Feed, type StatusAnswer, useOnAir } from '../../api';
import { ChevronIcon, Led, type LedTone, Panel } from '../../theme';
import { feedAge, feedDetails, feedSaid, feedsSummary, pickingWords, titleFirst } from './words';

function lamp(f: Feed): LedTone {
  if (f.state === 'ok') return 'green';
  return f.state === 'waiting' ? 'off' : 'red';
}

function Row({
  feed,
  now,
  open,
  onToggle,
  publicSite,
}: {
  feed: Feed;
  now: number;
  publicSite: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const details = useId();
  const trouble = feed.state === 'stale' || feed.state === 'failing';
  const picking = pickingWords(feed);
  return (
    <li className="status-feed">
      <button
        type="button"
        className="status-feed-row"
        aria-expanded={open}
        aria-controls={open ? details : undefined}
        onClick={onToggle}
      >
        <Led tone={lamp(feed)} />
        <span className="status-feed-name">{feed.name}</span>
        <span className="status-feed-words">
          <span className="status-feed-said">{feedSaid(feed)}</span>
          {picking ? <span className="status-feed-picking">{picking.row}</span> : null}
        </span>
        <span className="status-feed-age">{feedAge(feed, now)}</span>
        <span className="status-chevron">
          <ChevronIcon size={13} />
        </span>
      </button>
      {open ? (
        <div
          id={details}
          className="status-box status-detail"
          data-tone={trouble ? 'bad' : 'plain'}
        >
          {feedDetails(feed, now, publicSite).map((line, i) => (
            // The lines are rebuilt whole on every answer; two notes may read the same.
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list with no state of its own
            <p key={i} className={line.tone === 'bad' ? 'status-bad' : undefined}>
              {line.text}
            </p>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** Every station in lineup order, always all of them. A row opens, and stays open as data comes. */
export function Feeds({
  status,
  initialOpen = [],
}: {
  status: StatusAnswer;
  /** Names of the stations whose rows start open. */
  initialOpen?: readonly string[];
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(initialOpen));
  const { stations, publicSite } = useOnAir();
  const heading = useId();
  const summary = feedsSummary(status.feeds);
  // By name: a station's key can change while the page is open (#257).
  const toggle = (name: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  return (
    <Panel className="status-panel" aria-labelledby={heading}>
      <div className="status-head">
        <h3 id={heading}>Station feeds</h3>
        <span className={summary.tone === 'bad' ? 'status-bad' : undefined}>{summary.text}</span>
      </div>
      <p>In lineup order. Tap one for its details.</p>
      <ul className="status-list">
        {status.feeds.map((feed) => (
          <Row
            key={feed.slot}
            feed={{
              ...feed,
              said: titleFirst(
                feed.said,
                stations.find((s) => s.name === feed.name),
              ),
            }}
            now={status.now}
            publicSite={publicSite}
            open={open.has(feed.name)}
            onToggle={() => toggle(feed.name)}
          />
        ))}
      </ul>
    </Panel>
  );
}
