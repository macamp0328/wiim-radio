// Saved songs (issue #79, screen J): the list behind More, with whether each song reached the
// YouTube Music playlist. Nothing here removes a song ("No remove for now", 21 Dec 2026).
import { useEffect, useRef, useState } from 'react';
import { type SyncResult, safeHref, useOnAir, type YouTubeStatus } from '../../api';
import { Key, KeyLink, Led, type LedTone, Panel, Paper, PaperRow, ScreenAside } from '../../theme';
import { COPIED_MS } from '../bottom-keys/ShareButton';
import './saved.css';
import { sentence } from '../../theme/sentence';
import { SongRow } from './SongRow';
import { badgeFor, songLink, syncWords, waitingWords } from './words';

type Sync = { busy: true } | { busy: false; result: SyncResult | null } | null;

/** The YouTube Music panel: how the connection stands, the three keys and what the sync did. */
function YouTubePanel({
  youtube,
  waiting,
  saved,
  hidden,
}: {
  youtube: YouTubeStatus;
  waiting: number;
  saved: number;
  /** A song in the playlist came with no link: it is too old and YouTube could not be asked. */
  hidden: boolean;
}) {
  const { actions, inHouse } = useOnAir();
  const [sync, setSync] = useState<Sync>(null);
  const sending = useRef(false);

  async function syncNow() {
    if (waiting === 0 || sending.current) return;
    sending.current = true;
    setSync({ busy: true });
    const result = await actions.syncSaved();
    sending.current = false;
    setSync({ busy: false, result });
    // The connection has changed under us: fetch it again so the panel says so.
    if (result?.needs_setup) void actions.loadSaved();
  }

  const expired = youtube.auth_expired;
  const connected = youtube.connected && !expired;
  const playlist = safeHref(youtube.playlist_url);
  const tone: LedTone = connected ? 'green' : expired ? 'amber' : 'off';
  const busy = sync?.busy === true;
  const said = busy
    ? 'Syncing...'
    : sync
      ? syncWords(sync.result)
      : connected
        ? waitingWords(waiting, saved)
        : '';

  return (
    <Panel className="saved-youtube" aria-label="YouTube Music">
      <p className="saved-status">
        <Led tone={tone} />
        <span className="saved-status-name">
          {connected
            ? 'Connected to YouTube Music'
            : expired
              ? 'YouTube sign-in expired'
              : 'YouTube Music is not connected'}
        </span>
        {connected && youtube.playlist_name ? (
          <span className="saved-playlist">{youtube.playlist_name}</span>
        ) : null}
      </p>
      {connected ? null : (
        <p className="saved-line">
          {expired
            ? 'Songs are saved here. Sign in again to add them to the playlist.'
            : 'Songs are saved here. Set it up to add them to a playlist.'}
          {hidden ? ' Links not checked for 30 days are hidden until then.' : null}
        </p>
      )}
      {connected && hidden ? (
        <p className="saved-line">
          Some links are hidden until YouTube can be asked about them again.
        </p>
      ) : null}
      <div className="saved-keys">
        {playlist && (connected || expired) ? (
          <KeyLink
            className="saved-key saved-key-open"
            depth="low"
            href={playlist}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open playlist
          </KeyLink>
        ) : null}
        {connected ? (
          <Key
            className="saved-key saved-key-sync"
            depth="low"
            // Not `disabled`, which would throw a keyboard user off the key.
            aria-disabled={busy || waiting === 0}
            aria-busy={busy}
            data-action="sync"
            onClick={() => void syncNow()}
          >
            {busy ? 'Syncing...' : waiting > 0 ? `Sync pending (${waiting})` : 'All synced'}
          </Key>
        ) : inHouse ? (
          // The server's own set-up page: the page has none of its own. A hosted site has no such
          // thing yet, so it gets no key.
          <KeyLink className="saved-key saved-key-setup" depth="low" href="/youtube/setup">
            {expired ? 'Reconnect' : 'Set up YouTube Music'}
          </KeyLink>
        ) : null}
      </div>
      {/* Always in the page, so a screen reader hears what a sync said. A live region without
          role="status": the shell's one toast owns that role. */}
      <p className="saved-said" aria-live="polite">
        {sentence(said)}
      </p>
    </Panel>
  );
}

export default function Saved() {
  const { saved, youtube, serverNow, actions } = useOnAir();
  // The row whose link was just copied, to say so on the row for as long as a Share key does.
  const [copied, setCopied] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    void actions.loadSaved();
  }, [actions]);

  const data = saved.data;
  if (!data) {
    return (
      <div className="saved">
        <Paper aria-label="Saved songs list">
          {saved.error ? (
            <div className="saved-note" role="alert">
              <p>Could not load saved songs.</p>
              <p className="saved-reason">{sentence(saved.error)}</p>
              <Key
                className="saved-retry"
                depth="low"
                aria-disabled={saved.loading}
                onClick={() => {
                  if (!saved.loading) void actions.loadSaved();
                }}
              >
                {saved.loading ? 'Trying...' : 'Try again'}
              </Key>
            </div>
          ) : (
            <p className="saved-note" aria-live="polite">
              Loading saved songs...
            </p>
          )}
        </Paper>
      </div>
    );
  }

  const items = data.items;
  const status = data.youtube ?? youtube;
  const connected = Boolean(status?.connected && !status.auth_expired);
  const now = new Date(serverNow() * 1000);
  const hidden = items.some((item) => badgeFor(item).kind === 'ok' && !songLink(item));

  return (
    <div className="saved">
      <ScreenAside>{items.length} saved</ScreenAside>
      {status ? (
        <YouTubePanel
          youtube={status}
          waiting={data.pending}
          saved={items.length}
          hidden={hidden}
        />
      ) : null}
      {saved.error ? (
        <div className="saved-old" role="alert">
          <span>Could not refresh. This list may be old.</span>
          <Key className="saved-retry" depth="low" onClick={() => void actions.loadSaved()}>
            Try again
          </Key>
        </div>
      ) : null}
      <Paper aria-label="Saved songs list">
        <h3 className="paper-title">Saved, from every station</h3>
        {items.length ? (
          <ul className="saved-list">
            {items.map((item) => (
              <li key={item.id}>
                <PaperRow>
                  <SongRow
                    item={item}
                    now={now}
                    connected={connected}
                    copied={copied?.id === item.id}
                    onCopied={(id) => setCopied({ id })}
                  />
                </PaperRow>
              </li>
            ))}
          </ul>
        ) : (
          <p className="saved-note">
            No saved songs yet. Tap Save while a song plays, or on any song in Last 10, and it lands
            here.
          </p>
        )}
      </Paper>
      <p className="saved-foot">
        {connected
          ? 'Save on any song puts it here and on the playlist.'
          : 'Save on any song puts it here.'}
      </p>
    </div>
  );
}
