import { useEffect, useRef, useState } from 'react';
import { formatWhen, type SavedSong, useOnAir } from '../../api';
import { Key, KeyLink, ShareIcon } from '../../theme';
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

/** When nothing could share or copy: the message, selected, for the person to copy by hand. */
function CopyByHand({ text, onClose }: { text: string; onClose: () => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus();
    box.current?.select();
  }, []);
  return (
    <div className="saved-copy">
      <textarea ref={box} readOnly rows={3} value={text} aria-label="Copy this to share" />
      <Key className="saved-copy-close" depth="low" onClick={onClose}>
        Done
      </Key>
    </div>
  );
}

export interface SongRowProps {
  item: SavedSong;
  /** The server's clock, for "Today". */
  now: Date;
  connected: boolean;
  /** This row's link is on the clipboard. */
  copied: boolean;
  onCopied: (id: string | null) => void;
}

/** One ruled line of the paper: when, the song, where it stands, and keys to open and share it. */
export function SongRow({ item, now, connected, copied, onCopied }: SongRowProps) {
  const { actions } = useOnAir();
  const [sharing, setSharing] = useState(false);
  const [byHand, setByHand] = useState<string | null>(null);
  const busy = useRef(false);

  const title = item.title || 'Untitled';
  const badge = badgeFor(item);
  const link = songLink(item);
  const day = savedDay(item.saved_at, now);
  const who = [item.artist, item.station].filter(Boolean).join(' · ');
  const problem = badge.kind === 'error' ? errorWords(item.error, connected) : '';

  // Sharing asks YouTube for a link, which takes a moment: one press at a time.
  async function share() {
    if (busy.current) return;
    busy.current = true;
    setSharing(true);
    setByHand(null);
    onCopied(null);
    const done = await actions.share({
      station: item.station,
      title: item.title,
      artist: item.artist,
    });
    busy.current = false;
    setSharing(false);
    if (done.kind === 'copied') onCopied(item.id);
    else if (done.kind === 'copy-dialog') setByHand(done.text);
  }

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
        <Key
          className="saved-song-key saved-share"
          depth="flat"
          aria-label={`Share ${title}`}
          aria-busy={sharing}
          aria-disabled={sharing}
          onClick={() => void share()}
        >
          <ShareIcon size={21} />
        </Key>
      </div>
      {problem ? <p className="saved-problem">{problem}</p> : null}
      {byHand === null ? null : <CopyByHand text={byHand} onClose={() => setByHand(null)} />}
    </>
  );
}
