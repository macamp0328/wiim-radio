// The Status screen (#78): the engine room, under More. Streamers first, then every station feed,
// then the version, YouTube Music and HTTPS. It reads `GET /api/status` through the store, and
// changes one thing only: Bring up to date (see useBringUpToDate.ts).
import { useEffect } from 'react';
import { formatWhen, useOnAir } from '../../api';
import { ScreenAside } from '../../theme';
import { Https, Version, YouTubeMusic } from './About';
import { Feeds } from './Feeds';
import { Streamers } from './Streamers';
import './status.css';

/** Today's page asks this often while it is looked at. */
export const STATUS_EVERY_MS = 30_000;

export default function Status() {
  const { status, actions, ready, connection, inHouse } = useOnAir();
  // A hosted server has no streamers, and no status to give.
  const hosted = ready && connection === 'ok' && !inHouse;

  useEffect(() => {
    if (hosted) return;
    void actions.loadStatus();
    const look = () => {
      if (!document.hidden) void actions.loadStatus();
    };
    const every = setInterval(look, STATUS_EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', look);
    };
  }, [hosted, actions]);

  if (hosted) {
    return (
      <div className="status">
        <p>Status is only drawn in the house.</p>
      </div>
    );
  }
  const d = status.data;
  if (!d) {
    return (
      <div className="status">
        <p aria-live="polite" className={status.error ? 'status-bad' : undefined}>
          {status.error
            ? 'Dashboard server not reachable. Is it still running on the Mac?'
            : 'Loading'}
        </p>
      </div>
    );
  }
  return (
    <div className="status">
      {/* Never role="status": the shell's toast owns that one. Only a failure is read out, not
          the time every 30 seconds. */}
      {status.error ? null : (
        <ScreenAside>{`As of ${formatWhen(d.now)} \u00b7 every 30 s`}</ScreenAside>
      )}
      <p className="status-failed status-bad" aria-live="polite">
        {status.error
          ? `Dashboard server not reachable. This is what it said at ${formatWhen(d.now)}.`
          : ''}
      </p>
      <Streamers status={d} />
      <Feeds status={d} />
      <Version status={d} />
      <YouTubeMusic status={d} />
      <Https status={d} />
    </div>
  );
}
