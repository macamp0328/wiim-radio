import { useEffect, useRef } from 'react';
import { useOnAir } from '../../api';
import { Key } from '../../theme';
import { bindActions, browserMediaSession, writeMetadata } from './mediaSession';
import './player.css';

/**
 * The engine layer over the deck: no box of its own. The audio element itself lives in the data
 * layer (`createBrowserAudio`, driven by `actions.play` and `actions.stop` while the mode is This
 * phone), so there is one speaker and one truth. This layer adds what the page around the audio
 * needs: the Media Session (lock screen and headset controls) and the way to try again after a
 * failure.
 */
export default function Player() {
  const { mode, phone, stations, actions } = useOnAir();
  const station = stations.find((s) => s.slot === phone.slot) ?? null;

  // Where Play on the lock screen should go back to after a Stop.
  const lastSlot = useRef<number | null>(null);
  if (phone.slot !== null) lastSlot.current = phone.slot;

  // The station, song and artist, as they change.
  const { name, city, title, artist, show, art, logo, kind } = station ?? {};
  // biome-ignore lint/correctness/useExhaustiveDependencies: `station` is rebuilt every answer; its fields are the dependencies
  useEffect(() => {
    const session = browserMediaSession();
    if (!session) return;
    writeMetadata(session, { station, status: phone.status });
  }, [name, city, title, artist, show, art, logo, kind, phone.status, Boolean(station)]);

  // Lock-screen controls act on This phone only while it is the target. In House mode a phone
  // stream that is still going is paused by the browser's own default, which the data layer sees.
  const { play, stop } = actions;
  useEffect(() => {
    const session = browserMediaSession();
    if (!session || mode !== 'phone') return;
    return bindActions(session, {
      play: () => {
        if (lastSlot.current !== null) void play(lastSlot.current);
      },
      stop: () => void stop(),
    });
  }, [mode, play, stop]);

  const failed = mode === 'phone' && phone.slot !== null && phone.status === 'error';
  if (!failed || !station) return null;
  return (
    <div className="player-retry">
      <Key
        tone="red"
        depth="low"
        onClick={() => void play(station.slot)}
        aria-label={`Try ${station.name} again on this phone`}
      >
        Try again
      </Key>
    </div>
  );
}

/**
 * House or This phone: two latching keys in a dark housing, top right of the header. The choice is
 * remembered on the device by the data layer. Away from the house there are no streamers, so only
 * This phone exists and the switch is not drawn.
 */
export function PlayerSwitch() {
  const { ready, inHouse, mode, houseLive, phoneLive, phone, actions } = useOnAir();
  // Before the first answer nobody knows if there is a house. Its room is kept, out of sight and out
  // of reach, so the More key does not jump when the switch comes.
  if (ready && !inHouse) return null;

  const failed = mode === 'phone' && phone.slot !== null && phone.status === 'error';
  const side = (
    which: 'house' | 'phone',
    label: string,
    word: string,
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
      aria-label={[word, note].filter(Boolean).join(', ')}
      onClick={() => {
        if (which === 'phone' && failed && phone.slot !== null) void actions.play(phone.slot);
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
      aria-label="Where it plays"
      style={ready ? undefined : { visibility: 'hidden' }}
    >
      {side('house', 'HOUSE', 'House', houseLive, houseLive ? 'playing' : null)}
      {side(
        'phone',
        'PHONE',
        'This phone',
        phoneLive,
        failed ? 'could not play, tap to try again' : phoneLive ? 'playing' : null,
      )}
    </fieldset>
  );
}
