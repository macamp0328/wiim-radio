import { useEffect, useRef, useState } from 'react';
import { deviceWord, type StationRow, useOnAir } from '../../api';
import { Key, Paper } from '../../theme';
import { ANTENNA_JOKES } from './antenna';
import { bindActions, browserMediaSession, writeMetadata } from './mediaSession';
import { useLockPicture } from './picture';
import './player.css';
import { useTabTitle } from './tabTitle';

/**
 * The engine layer over the deck: no box of its own. The audio element itself lives in the data
 * layer (`createBrowserAudio`, driven by `actions.play` and `actions.stop` while the mode is This
 * phone), so there is one speaker and one truth. This layer adds what the page around the audio
 * needs: the Media Session (lock screen and headset controls), the tab's title (the house's too,
 * tabTitle.ts) and what is said when the signal is gone. Play for a paused phone is in the strip,
 * where the paused thing is.
 */
export default function Player() {
  const onAir = useOnAir();
  const { mode, phone, stations, actions } = onAir;
  const station = stations.find((s) => s.slot === phone.slot) ?? null;
  useTabTitle(onAir);

  // The station Play on the lock screen goes back to after a Stop. By name: its key can change (#257).
  const lastName = useRef<string | null>(null);
  if (station) lastName.current = station.name;
  const lineup = useRef(stations);
  lineup.current = stations;

  // The station, song, artist and picture, as they change.
  const picture = useLockPicture(station?.art, station?.logo, station?.art_large);
  const { name, city, title, artist, show, kind } = station ?? {};
  // biome-ignore lint/correctness/useExhaustiveDependencies: `station` and `picture` are rebuilt every time; their fields are the dependencies
  useEffect(() => {
    const session = browserMediaSession();
    if (!session) return;
    writeMetadata(session, { station, status: phone.status, picture });
  }, [name, city, title, artist, show, kind, picture.src, phone.status, Boolean(station)]);

  // Lock-screen controls act on this phone's own stream, while This phone is the target or it still
  // holds a station. In House mode with nothing here they are left alone.
  const ours = mode === 'phone' || phone.slot !== null;
  const { resumePhone, pausePhone, stopPhone } = actions;
  useEffect(() => {
    const session = browserMediaSession();
    if (!session || !ours) return;
    return bindActions(session, {
      play: () => {
        const last = lineup.current.find((s) => s.name === lastName.current);
        if (last) void resumePhone(last.slot); // one that has left is not replaced by another
      },
      pause: pausePhone,
      stop: stopPhone,
    });
  }, [ours, resumePhone, pausePhone, stopPhone]);

  if (mode !== 'phone' || !station) return null;
  const trying = phone.status === 'loading' && phone.lost;
  if (!trying && phone.status !== 'error') return null;
  return (
    <SignalGone
      station={station}
      trying={Boolean(trying)}
      lost={Boolean(phone.lost)}
      retry={() => void resumePhone()}
    />
  );
}

/** Which joke is up: the next one each time the signal goes, for as long as the page lives. */
let turn = 0;

function SignalGone({
  station,
  trying,
  lost,
  retry,
}: {
  station: StationRow;
  trying: boolean;
  /** False when the browser refused to start: the signal is fine, so there is no joke to tell. */
  lost: boolean;
  retry: () => void;
}) {
  const [joke] = useState(() => ANTENNA_JOKES[turn++ % ANTENNA_JOKES.length]);
  const head = trying ? 'Signal lost. Trying again' : lost ? 'Signal lost' : 'It would not start';
  return (
    <Paper className="player-gone" title={head} aria-live="polite">
      {/* Only a station on the air itself can be caught; an older server does not say. */}
      {lost && station.look?.signal === true ? <p className="player-joke">{joke}</p> : null}
      <Key
        tone="ink"
        className="player-again"
        onClick={retry}
        aria-label={`Try ${station.name} again on this ${deviceWord()}`}
      >
        Try again
      </Key>
    </Paper>
  );
}

/**
 * House or This phone: two latching keys in a dark housing, top right of the header. The choice is
 * remembered on the device by the data layer. Away from the house there are no streamers, so only
 * This phone exists and the switch is not drawn.
 */
export function PlayerSwitch() {
  const { inHouse, publicSite, mode, houseLive, phoneLive, phone, actions } = useOnAir();
  // The public site has no house, and knows it before the first answer. Elsewhere, until an answer
  // says there is one, the room is kept, out of sight and out of reach, so the More key does not
  // jump when the switch comes.
  if (publicSite) return null;

  const word = deviceWord();
  const failed = mode === 'phone' && phone.slot !== null && phone.status === 'error';
  const paused = mode === 'phone' && phone.slot !== null && phone.status === 'paused';
  const side = (
    which: 'house' | 'phone',
    label: string,
    spoken: string,
    live: boolean,
    note: string | null,
  ) => (
    <button
      type="button"
      className="player-key"
      data-side={which}
      data-live={live ? 'true' : undefined}
      data-failed={which === 'phone' && failed ? 'true' : undefined}
      aria-pressed={mode === which}
      aria-label={[spoken, note].filter(Boolean).join(', ')}
      onClick={() => {
        if (which === 'phone' && (failed || paused)) void actions.resumePhone();
        else actions.setMode(which);
      }}
    >
      {label}
      <i className="player-lamp" aria-hidden="true" />
    </button>
  );

  return (
    <fieldset
      className="player-switch"
      data-word={word}
      aria-label="Where it plays"
      style={inHouse ? undefined : { visibility: 'hidden' }}
    >
      {side('house', 'House', 'House', houseLive, houseLive ? 'playing' : null)}
      {side(
        'phone',
        word.charAt(0).toUpperCase() + word.slice(1),
        `This ${word}`,
        phoneLive,
        failed
          ? 'could not play, tap to try again'
          : paused
            ? 'paused, tap to play'
            : phoneLive
              ? 'playing'
              : null,
      )}
    </fieldset>
  );
}
