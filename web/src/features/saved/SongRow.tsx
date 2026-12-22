import { formatWhen, type SavedSong } from '../../api';
import { KeyLink, PlayIcon } from '../../theme';
import { ShareButton } from '../bottom-keys';
import { shortName } from '../keys/what';
import { badgeFor, errorWords, savedDay, songLink } from './words';

export interface SongRowProps {
  item: SavedSong;
  /** The server's clock, for "Today". */
  now: Date;
  connected: boolean;
  /** This row's link is on the clipboard. */
  copied: boolean;
  onCopied: (id: string) => void;
}

/** One ruled line of the paper: when, the song, where it stands, and keys to open and share it. */
export function SongRow({ item, now, connected, copied, onCopied }: SongRowProps) {
  const title = item.title || 'Untitled';
  const badge = badgeFor(item);
  const link = songLink(item);
  const day = savedDay(item.saved_at, now);
  const who = [item.artist, shortName(item.station)].filter(Boolean).join(' · ');
  const problem = badge.kind === 'error' ? errorWords(item.error, connected) : '';

  return (
    <>
      <div className="saved-row">
        <span className="saved-when">
          {item.saved_at ? (
            <time dateTime={new Date(item.saved_at * 1000).toISOString()}>
              <span aria-hidden="true">{day}</span>
              <span className="visually-hidden">Saved {formatWhen(item.saved_at, { now })}</span>
            </time>
          ) : null}
        </span>
        <span className="saved-text">
          <span className="saved-title">{title}</span>
          <span className="saved-sub">
            <span className="saved-badge" data-kind={badge.kind}>
              {badge.label}
            </span>
            <span className="saved-who" data-copied={copied || undefined}>
              <span>{who}</span>
              {copied ? <span className="saved-copied">link copied</span> : null}
            </span>
          </span>
        </span>
        {link ? (
          <KeyLink
            className="saved-song-key saved-play"
            depth="flat"
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${title} in YouTube Music`}
          >
            <PlayIcon />
          </KeyLink>
        ) : badge.kind === 'pending' ? (
          <span className="saved-key-room" />
        ) : null}
        <ShareButton size="row" song={item} onCopied={() => onCopied(item.id)} />
      </div>
      {problem ? <p className="saved-problem">{problem}</p> : null}
    </>
  );
}
