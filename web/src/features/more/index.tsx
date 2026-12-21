import { useId } from 'react';
import { type Device, type SavedAnswer, safeHref, useOnAir, type YouTubeStatus } from '../../api';
import { KeyLink, Led, LinkRow, Panel } from '../../theme';
import './more.css';

// More, "round the back" (#76, screen F): the rows that lead to everything that would distract
// from listening. The shell draws the frame, the heading and the back crumb; this draws the rows.
// Nothing here calls for attention: a streamer that needs a look is said inside Status.

/** What the Saved songs row says, from the count and (once it has loaded) the saved list. */
function savedLine(
  count: number,
  saved: SavedAnswer | null,
  youtube: YouTubeStatus | null,
): string {
  if (count === 0) return 'Nothing saved yet';
  const base = `${count} saved`;
  if (!saved?.items.length) return base;
  const added = saved.items.filter((song) => song.playlist_status === 'added').length;
  if (added === saved.items.length) {
    return `${base}. ${count === 1 ? 'It is' : 'They are'} in YouTube Music too`;
  }
  if (saved.pending > 0 && youtube?.connected) return `${base}. ${saved.pending} waiting to sync`;
  return added === 0 ? `${base}. Not in YouTube Music yet` : `${base}. ${added} in YouTube Music`;
}

function youtubeLine(youtube: YouTubeStatus | null): string {
  if (!youtube) return 'Saved songs as a playlist';
  if (youtube.auth_expired) return 'Sign-in expired. Connect it again';
  if (!youtube.connected) return 'Not connected. Set it up to get a playlist';
  return `Connected. Saved songs go to your ${youtube.playlist_name || 'On Air'} playlist`;
}

function streamersLine(devices: readonly Device[]): string {
  if (devices.length === 0) return 'No streamers found';
  const on = devices.filter((d) => d.ok).length;
  return `${on} of ${devices.length} ${devices.length === 1 ? 'streamer is' : 'streamers are'} on`;
}

/** The way into Status, drawn as in F: who is there, then the key. Plain words, no warnings. */
function Streamers({ devices }: { devices: readonly Device[] }) {
  const title = useId();
  return (
    <Panel className="more-streamers" aria-labelledby={title}>
      <h3 className="more-streamers-title" id={title}>
        Streamers
      </h3>
      <ul className="more-streamer-list">
        {devices.map((d) => (
          <li className="more-streamer" key={d.ip}>
            <Led tone={d.ok ? 'green' : 'off'} />
            <span className="more-streamer-name">{d.name}</span>
            <span className="more-streamer-state">
              {!d.ok ? 'off' : d.state === 'play' ? 'playing' : 'ready'}
            </span>
          </li>
        ))}
      </ul>
      <KeyLink className="more-status-key" href="#/status">
        Open the status page
      </KeyLink>
      <p className="more-note">{streamersLine(devices)}</p>
    </Panel>
  );
}

export default function More() {
  const { inHouse, devices, savedCount, saved, youtube } = useOnAir();
  // Today's own set-up page, on the server this page came from (decision 13: it is not rebuilt).
  const https = safeHref(new URL('/https', window.location.href).href);
  return (
    <>
      <LinkRow title="Signal map" sub="Where the stations are, and the time there" href="#/map" />
      {inHouse ? <Streamers devices={devices} /> : null}
      <LinkRow
        title="Saved songs"
        sub={savedLine(savedCount, saved.data, youtube)}
        href="#/saved"
      />
      {inHouse && https ? (
        <LinkRow
          title="Full screen and HTTPS"
          sub="Set this phone up to open On Air like an app"
          href={https}
        />
      ) : null}
      <LinkRow title="YouTube Music" sub={youtubeLine(youtube)} href="#/youtube" />
    </>
  );
}

// The More key in the header, between the light and the House or This phone switch (slot
// "more-key"). The shell mounts it by this fixed name. It reads nothing from the store on
// purpose: it has no dot and no badge, whatever the state.
export function MoreKey() {
  return (
    <KeyLink
      className="more-key"
      depth="low"
      href="#/more"
      aria-label="More: the map, saved songs and set-up"
    >
      More
    </KeyLink>
  );
}
