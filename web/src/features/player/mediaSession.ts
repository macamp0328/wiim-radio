// Lock-screen and headset controls for the This phone stream, through the Media Session. The
// functions here take the session as an argument so a test can hand in a pretend one.
import { type StationRow, safeHref } from '../../api';

/** The slice of `navigator.mediaSession` this piece uses. */
export interface MediaSessionLike {
  metadata: MediaMetadata | null;
  playbackState: MediaSessionPlaybackState;
  setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void;
}

export interface MediaFields {
  title: string;
  artist: string;
  album: string;
  artwork: { src: string }[];
}

/** What the lock screen says: the song (or the station when there is none), who plays it, the station. */
export function mediaFields(
  station: Pick<
    StationRow,
    'name' | 'city' | 'title' | 'artist' | 'show' | 'art' | 'logo' | 'kind'
  >,
): MediaFields {
  // A programme name stands where a song would: not a song, so the station is the title.
  const programme = station.kind === 'programme';
  const art = safeHref(station.art) ?? safeHref(station.logo);
  return {
    title: (!programme && station.title) || station.name,
    artist: (programme ? station.title : station.artist) || station.show || station.city || '',
    album: station.name,
    artwork: art ? [{ src: art }] : [],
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
  status: 'stopped' | 'loading' | 'playing' | 'error';
}

/** Put the station, song and artist on the lock screen, or take them off when nothing plays here. */
export function writeMetadata(session: MediaSessionLike, { station, status }: MediaState): void {
  try {
    if (!station || status === 'stopped') {
      session.metadata = null;
      session.playbackState = 'none';
      return;
    }
    if (typeof MediaMetadata !== 'undefined') {
      session.metadata = new MediaMetadata(mediaFields(station));
    }
    // A stream that is still loading is on its way; a failed one waits for Play to try again.
    session.playbackState = status === 'error' ? 'paused' : 'playing';
  } catch {
    // A browser that refuses one of these is no reason to break the page.
  }
}

export interface MediaActions {
  play(): void;
  stop(): void;
}

/** Play, pause and stop from the lock screen or a headset. Returns the way to let them go. */
export function bindActions(session: MediaSessionLike, { play, stop }: MediaActions): () => void {
  const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', play],
    ['pause', stop],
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
