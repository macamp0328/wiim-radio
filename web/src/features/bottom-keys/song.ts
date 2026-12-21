import { isSong, songKey } from '../../api';

/**
 * Anything that names a song: a history entry or a saved song as they come from the server, or the
 * playing station's row (which has no `station` field, so give the button `station={row.name}`).
 */
export interface KeyedSong {
  station?: string;
  title?: string;
  artist?: string;
  album?: string;
  /** "programme": a show's name stands where a song would. */
  kind?: string;
  /** "Feed unavailable" and the like. */
  note?: string;
}

export interface SongButtonProps {
  /** The song to act on. `null` or nothing draws the key unavailable ("nothing is playing"). */
  song: KeyedSong | null | undefined;
  /** The station's name, when `song` does not carry it. It wins over `song.station`. */
  station?: string;
  /** `deck` (default) is the tall labelled key; `row` is the small icon key on a list row. */
  size?: 'deck' | 'row';
  /** Added to the key's class, so a parent can size it in its own row. */
  className?: string;
}

export type Picked =
  | {
      ok: true;
      /** The same for the same song however it is spelled. */
      id: string;
      /** What Save and Share send. */
      song: { station: string; title: string; artist: string; album: string };
      /** The title and artist, for the key's accessible name. */
      words: string;
    }
  /** `why` finishes "Save: ..." for a screen reader. */
  | { ok: false; why: string };

/** Is there a song here to save or share, and if not, why not? */
export function pickSong(song: KeyedSong | null | undefined, station?: string): Picked {
  if (!song) return { ok: false, why: 'nothing is playing' };
  if (song.kind === 'programme') return { ok: false, why: 'this is a programme, not a song' };
  const name = station ?? song.station;
  if (!isSong(song) || !song.title || !name) {
    return { ok: false, why: 'the station has not named a song' };
  }
  const { title, artist = '', album = '' } = song;
  return {
    ok: true,
    id: songKey(title, artist),
    song: { station: name, title, artist, album },
    words: artist ? `${title} by ${artist}` : title,
  };
}
