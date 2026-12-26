import { type CSSProperties, useState } from 'react';
import { useOnAir } from '../../api';
import { HeartIcon } from '../../theme';
import { SongKey } from './SongKey';
import { pickSong, type SongButtonProps } from './song';

/** Said when a save could only be kept here: Saved songs has the way to the sign-in. */
export const SET_UP_POINTER = 'Saved here. Connect YouTube Music: More, then Saved songs.';

/** Where each of the three little hearts drifts to, how far it turns, and when it starts. */
const PUFFS = [
  { dx: -24, turn: -22, delay: 0 },
  { dx: 3, turn: 8, delay: 0.07 },
  { dx: 27, turn: 24, delay: 0.14 },
];

/** The Save key. Its props are described at the top of `index.tsx`. The public site has none. */
export function SaveButton({ song, station, size = 'deck', className }: SongButtonProps) {
  const { actions, isSaved, isSaving, publicSite } = useOnAir();
  // The tap whose heart is popping: which song it was for, and a count so each tap plays again.
  const [tap, setTap] = useState({ id: '', n: 0 });

  const picked = pickSong(song, station);
  // Another song: that tap is over, or its hearts would fly again when the song comes back.
  if (tap.id && !(picked.ok && picked.id === tap.id)) setTap({ id: '', n: tap.n });
  const saved = picked.ok && isSaved(picked.song.title, picked.song.artist);
  const saving = picked.ok && isSaving(picked.song.title, picked.song.artist);
  // The key goes down with a filled heart the moment it is pressed, and reads SAVED once it is.
  const down = saved || saving;
  const popping = picked.ok && tap.id === picked.id ? tap.n : 0;

  const onClick = async () => {
    if (!picked.ok || saving) return;
    setTap((t) => ({ id: picked.id, n: t.n + 1 }));
    const result = await actions.save(picked.song);
    if (result?.needs_setup) actions.toast(SET_UP_POINTER, 'warn');
  };

  // Saved songs do not exist on the public site until there are accounts (#95).
  if (publicSite) return null;

  let name: string;
  if (!picked.ok) name = `Save: ${picked.why}`;
  else if (saving) name = `Saving ${picked.words}`;
  else if (saved) name = `Saved: ${picked.words}`;
  else name = `Save ${picked.words}`;

  return (
    <SongKey
      size={size}
      className={className}
      name={name}
      word={saving ? 'Saving' : saved ? 'Saved' : 'Save'}
      tone={down ? 'white' : 'cream'}
      latched={picked.ok ? down : undefined}
      busy={saving}
      unavailable={!picked.ok}
      onClick={() => void onClick()}
      icon={
        <span key={popping} className={popping ? 'bk-icon bk-pop' : 'bk-icon'}>
          <HeartIcon filled={down} size={size === 'row' ? 21 : 19} />
        </span>
      }
    >
      {popping
        ? PUFFS.map((puff) => (
            <span
              key={`${popping}:${puff.dx}`}
              className="bk-puff"
              aria-hidden="true"
              style={
                {
                  '--dx': `${puff.dx}px`,
                  '--turn': `${puff.turn}deg`,
                  animationDelay: `${puff.delay}s`,
                } as CSSProperties
              }
            >
              <HeartIcon filled size={14} />
            </span>
          ))
        : null}
    </SongKey>
  );
}
