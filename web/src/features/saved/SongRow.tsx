import { formatWhen, type SavedSong } from '../../api';
import { KeyLink } from '../../theme';
import { ShareButton } from '../bottom-keys';
import { badgeFor, errorWords, savedDay, songLink } from './words';

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19">
      <path
        d="M8 5.5v13l11-6.5Z"
        fill="var(--red-hot)"
        stroke="var(--ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
  const who = [item.artist, item.station].filter(Boolean).join(' · ');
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
            {copied ? (
              <span className="saved-who saved-copied">link copied, ready to paste</span>
            ) : (
              <span className="saved-who">{who}</span>
            )}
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
        ) : null}
        <ShareButton size="row" song={item} onCopied={() => onCopied(item.id)} />
      </div>
      {problem ? <p className="saved-problem">{problem}</p> : null}
    </>
  );
}
