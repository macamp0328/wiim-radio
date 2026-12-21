import type { Device, SavedAnswer, YouTubeStatus } from '../../api';

// The one line under each live row of the More screen, from what the store holds.

/** What the Saved songs row says, from the count and (once it has loaded) the saved list. */
export function savedLine(
  count: number,
  saved: SavedAnswer | null,
  youtube: YouTubeStatus | null,
): string {
  if (count === 0) return 'Nothing saved yet';
  const base = `${count} saved`;
  // Just after a save the count is ahead of the list until the list is fetched again: say only
  // the count rather than something about songs the list does not hold yet.
  if (saved?.items.length !== count) return base;
  const added = saved.items.filter((song) => song.playlist_status === 'added').length;
  if (added === saved.items.length) {
    return `${base}. ${count === 1 ? 'It is' : 'They are'} in YouTube Music too`;
  }
  if (saved.pending > 0 && youtube?.connected) return `${base}. ${saved.pending} waiting to sync`;
  return added === 0 ? `${base}. Not in YouTube Music yet` : `${base}. ${added} in YouTube Music`;
}

export function youtubeLine(youtube: YouTubeStatus | null): string {
  if (!youtube) return 'Saved songs as a playlist';
  if (youtube.auth_expired) return 'Sign-in expired. Connect it again';
  if (!youtube.connected) return 'Not connected. Set it up to get a playlist';
  return `Connected. Saved songs go to your ${youtube.playlist_name || 'On Air'} playlist`;
}

export function streamersLine(devices: readonly Device[]): string {
  if (devices.length === 0) return 'No streamers found';
  const on = devices.filter((d) => d.ok).length;
  return `${on} of ${devices.length} ${devices.length === 1 ? 'streamer is' : 'streamers are'} on`;
}
