import { useEffect, useRef, useState } from 'react';
import { useOnAir } from '../../api';
import { ShareIcon } from '../../theme';
import { CopyDialog } from './CopyDialog';
import { SongKey } from './SongKey';
import { pickSong, type SongButtonProps } from './song';

/** How long the key reads COPIED. */
export const COPIED_MS = 3000;

/** Said when the server cannot make a link until YouTube Music is set up. */
export const SHARE_SET_UP_POINTER =
  'To share song links, connect YouTube Music: More, then Saved songs.';

export interface ShareButtonProps extends SongButtonProps {
  /** The link went to the clipboard: for a row that says so beside its song. */
  onCopied?: () => void;
}

/** The Share key. Its props are described at the top of `index.tsx`. */
export function ShareButton({
  song,
  station,
  size = 'deck',
  className,
  onCopied,
}: ShareButtonProps) {
  const { actions, youtube } = useOnAir();
  const picked = pickSong(song, station);
  const id = picked.ok ? picked.id : '';

  const [tap, setTap] = useState({ id: '', n: 0 });
  // Another song: that tap is over, or its arrow would fly again when the song comes back.
  if (tap.id && tap.id !== id) setTap({ id: '', n: tap.n });
  const [sending, setSending] = useState('');
  const [copied, setCopied] = useState('');
  const [byHand, setByHand] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(''), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const onClick = async () => {
    if (!picked.ok || inFlight.current.has(picked.id)) return;
    inFlight.current.add(picked.id);
    setTap((t) => ({ id: picked.id, n: t.n + 1 }));
    setSending(picked.id);
    try {
      const done = await actions.share(picked.song);
      if (done.kind === 'copied') {
        setCopied(picked.id);
        onCopied?.();
      } else if (done.kind === 'copy-dialog') setByHand(done.text);
      else if (done.kind === 'failed' && youtube && !youtube.has_search) {
        // Only for the server's "connect YouTube Music first": any other failure keeps its words.
        if (done.message.includes('YouTube')) actions.toast(SHARE_SET_UP_POINTER, 'warn');
      }
    } finally {
      inFlight.current.delete(picked.id);
      setSending((now) => (now === picked.id ? '' : now));
    }
  };

  const flying = picked.ok && tap.id === id ? tap.n : 0;

  return (
    <>
      <SongKey
        size={size}
        className={className}
        name={picked.ok ? `Share ${picked.words}` : `Share: ${picked.why}`}
        word={picked.ok && copied === id ? 'Copied' : 'Share'}
        busy={picked.ok && sending === id}
        held={picked.ok && sending === id}
        unavailable={!picked.ok}
        onClick={() => void onClick()}
        icon={
          <span key={flying} className={flying ? 'bk-icon bk-fly' : 'bk-icon'}>
            <ShareIcon size={size === 'row' ? 21 : 19} />
          </span>
        }
      />
      {byHand === null ? null : <CopyDialog text={byHand} onClose={() => setByHand(null)} />}
    </>
  );
}
