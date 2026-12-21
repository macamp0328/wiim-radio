import { useEffect, useState } from 'react';
import { safeHref, useOnAir, type YouTubeStatus } from '../../api';
import { Key, Led, Panel } from '../../theme';

function songs(n: number): string {
  return `${n} saved ${n === 1 ? 'song' : 'songs'} waiting to sync.`;
}

/** Whether YouTube Music is connected, the playlist, and the songs waiting to go to it. */
export function Connection({ youtube }: { youtube: YouTubeStatus }) {
  const { saved, actions } = useOnAir();
  const [syncing, setSyncing] = useState(false);
  const { loadSaved } = actions;

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  async function sync() {
    setSyncing(true);
    await actions.syncSaved();
    // The answer may have been "sign in again": look at once, not at the next poll.
    await actions.refresh();
    setSyncing(false);
  }

  const { connected, auth_expired: expired, playlist_name: name } = youtube;
  const waiting = saved.data?.pending;
  const uncounted = waiting === undefined && saved.error !== null;
  const link = safeHref(youtube.playlist_url);

  return (
    <Panel className="yt-card">
      <div className="yt-status">
        <Led tone={connected ? 'green' : expired ? 'red' : 'off'} />
        <h3 className="yt-status-title">
          {connected ? 'Connected to YouTube Music' : expired ? 'Sign-in expired' : 'Not connected'}
        </h3>
        {connected ? (
          <p className="yt-playlist">
            Playlist:{' '}
            {link ? (
              <a className="yt-link" href={link} target="_blank" rel="noopener noreferrer">
                {name}
              </a>
            ) : (
              name
            )}
          </p>
        ) : null}
      </div>
      {connected ? (
        <div className="yt-sync">
          <Key
            depth="low"
            tone={waiting === 0 ? 'cream' : 'amber'}
            disabled={syncing || waiting === 0 || (waiting === undefined && !uncounted)}
            onClick={() => void sync()}
          >
            Sync pending songs
          </Key>
          <p aria-live="polite">
            {syncing
              ? 'Syncing pending songs...'
              : uncounted
                ? 'Could not count the saved songs.'
                : waiting === undefined
                  ? 'Counting saved songs...'
                  : waiting === 0
                    ? 'All saved songs are synced.'
                    : songs(waiting)}
          </p>
        </div>
      ) : (
        <>
          <p>
            {expired
              ? 'Your YouTube sign-in expired. Click below to reconnect.'
              : 'Connect a free Google OAuth client so saved songs go straight into your YouTube Music playlist and Share produces direct song links.'}
          </p>
          {waiting ? <p>{songs(waiting)}</p> : null}
        </>
      )}
    </Panel>
  );
}
