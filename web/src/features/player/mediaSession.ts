// Lock-screen and headset controls for the This phone stream, through the Media Session. The
// functions here take the session as an argument so a test can hand in a pretend one.
import { type PhoneStatus, SITE_NAME, type StationRow } from '../../api';
import type { Picture } from './picture';

/** The slice of `navigator.mediaSession` this piece uses. */
export interface MediaSessionLike {
  metadata: MediaMetadata | null;
  playbackState: MediaSessionPlaybackState;
  setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void;
  setPositionState?(state?: MediaPositionState): void;
}

export interface MediaFields {
  title: string;
  artist: string;
  album: string;
}

/**
 * What the lock screen says. The browser's player shows two lines, a title and an "artist", so the
 * second one carries who is playing, the station and the site: the song first, so that a long name
 * cuts the end and not the song. The station and the site are the "album" too, for a car's screen.
 */
export function mediaFields(
  station: Pick<StationRow, 'name' | 'city' | 'title' | 'artist' | 'show' | 'kind'>,
): MediaFields {
  // A programme name stands where a song would: not a song, so the station is the title.
  const programme = station.kind === 'programme';
  const song = programme ? '' : (station.title ?? '');
  const line = song
    ? [station.artist, station.name]
    : [(programme ? station.title : station.show) || station.city];
  return {
    title: song || station.name,
    artist: [...line, SITE_NAME].filter(Boolean).join(' · '),
    album: `${station.name} · ${SITE_NAME}`,
  };
}

/** The pretend or real session of this browser, or null when it has none (older browsers). */
export function browserMediaSession(): MediaSessionLike | null {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator
    ? navigator.mediaSession
    : null;
}

export interface MediaState {
  station: Parameters<typeof mediaFields>[0] | null;
  status: PhoneStatus;
  picture: Picture;
}

/** Put the station, song, artist and picture on the lock screen, or take them off after a Stop. */
export function writeMetadata(
  session: MediaSessionLike,
  { station, status, picture }: MediaState,
): void {
  try {
    if (!station || status === 'stopped') {
      session.metadata = null;
      session.playbackState = 'none';
      session.setPositionState?.();
      return;
    }
    if (typeof MediaMetadata !== 'undefined') {
      session.metadata = new MediaMetadata({ ...mediaFields(station), artwork: [picture] });
    }
    // A stream that is still loading is on its way; a paused or failed one waits for Play.
    session.playbackState = status === 'paused' || status === 'error' ? 'paused' : 'playing';
    // Radio has no length. Unsaid, the silence that covers a drop shows as a file with a bar.
    session.setPositionState?.({ duration: Number.POSITIVE_INFINITY });
  } catch {
    // A browser that refuses one of these is no reason to break the page.
  }
}

export interface MediaActions {
  play(): void;
  pause(): void;
  stop(): void;
}

/** Play, pause and stop from the lock screen or a headset. Returns the way to let them go. */
export function bindActions(
  session: MediaSessionLike,
  { play, pause, stop }: MediaActions,
): () => void {
  const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', play],
    ['pause', pause],
    ['stop', stop],
  ];
  for (const [name, handler] of actions) {
    try {
      session.setActionHandler(name, handler);
    } catch {
      // This browser does not know that action.
    }
  }
  return () => {
    for (const [name] of actions) {
      try {
        session.setActionHandler(name, null);
      } catch {
        // as above
      }
    }
  };
}
