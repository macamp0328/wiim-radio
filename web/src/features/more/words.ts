import { type Device, needsLook, type SavedAnswer, type YouTubeStatus } from '../../api';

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
  // Not the playlist's name: it can be any length, and Saved songs and YouTube Music both show it.
  return 'Connected. Songs go to your playlist';
}

/** "A", "A and B", "A, B and C". */
function listed(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Under the status key: what is wrong and where it is put right, or else how many are on. */
export function streamersLine(devices: readonly Device[]): string {
  if (devices.length === 0) return 'No streamers found';
  const named = (what: ReturnType<typeof needsLook>) =>
    devices.filter((d) => needsLook(d) === what).map((d) => d.name);
  const behind = named('presets behind');
  const changed = named('firmware changed');
  const wrong: string[] = [];
  if (behind.length) {
    const fix = behind.length === 1 ? 'it right in two taps' : 'them right, two taps each';
    wrong.push(`${listed(behind)} missed a lineup change. Status puts ${fix}.`);
  }
  if (changed.length) {
    const need = changed.length === 1 ? 'needs' : 'need';
    wrong.push(`${listed(changed)} ${need} a look after a firmware change. Status says why.`);
  }
  if (wrong.length) return wrong.join(' ');
  const on = devices.filter((d) => d.ok).length;
  return `${on} of ${devices.length} ${devices.length === 1 ? 'streamer is' : 'streamers are'} on`;
}
