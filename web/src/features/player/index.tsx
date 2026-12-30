import { useEffect, useRef, useState } from 'react';
import { deviceWord, type StationRow, useOnAir } from '../../api';
import { Key, Paper, usePresence } from '../../theme';
import { ANTENNA_JOKES } from './antenna';
import { bindActions, browserMediaSession, writeMetadata } from './mediaSession';
import { useLockPicture } from './picture';
import './player.css';
import { useTabTitle } from './tabTitle';

/**
 * The engine layer over the deck: no box of its own. The audio element itself lives in the data
 * layer (`createBrowserAudio`, driven by `actions.play` and `actions.stop` on the public site), so there is one speaker and one truth. This layer adds what the page around the audio
 * needs: the Media Session (lock screen and headset controls), the tab's title (the house's too,
 * tabTitle.ts) and what is said when the signal is gone. Play for a paused phone is in the strip,
 * where the paused thing is.
 */
export default function Player() {
  const onAir = useOnAir();
  const { publicSite, phone, stations, abroad, actions } = onAir;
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

  // Lock-screen controls act on this phone's own stream. The Mac's page has none (#388).
  const { resumePhone, pausePhone, stopPhone } = actions;
  useEffect(() => {
    const session = browserMediaSession();
    if (!session || !publicSite) return;
    return bindActions(session, {
      play: () => {
        const last = lineup.current.find((s) => s.name === lastName.current);
        if (last) void resumePhone(last.slot); // one that has left is not replaced by another
      },
      pause: pausePhone,
      stop: stopPhone,
    });
  }, [publicSite, resumePhone, pausePhone, stopPhone]);

  const trying = phone.status === 'loading' && Boolean(phone.lost);
  const gone =
    publicSite && station && (trying || phone.status === 'error')
      ? {
          station,
          trying,
          lost: Boolean(phone.lost),
          abroad,
          silent: Boolean(phone.unheard),
          // With no network at all, a VPN is not the reason.
          over: !trying && Boolean(phone.lost) && globalThis.navigator?.onLine !== false,
        }
      : null;
  const { shown, leaving } = usePresence(gone, SINK_MS);
  return shown ? (
    <SignalGone {...shown} leaving={leaving} retry={() => void resumePhone()} />
  ) : null;
}

/** `player-sink` in player.css. */
export const SINK_MS = 150;

/** Which joke is up: the next one each time the signal goes, for as long as the page lives. */
let turn = 0;

function SignalGone({
  station,
  trying,
  lost,
  abroad,
  silent,
  over,
  leaving,
  retry,
}: {
  station: StationRow;
  trying: boolean;
  /** False when the browser refused to start: the signal is fine, so there is no joke to tell. */
  lost: boolean;
  /** Known to be outside the USA, where no antenna picks these stations up. */
  abroad: boolean;
  /**
   * It never made a sound: the station may not play where the listener is, or where their VPN comes
   * out. The browser does not say why, so the words do not claim to know (#307).
   */
  silent: boolean;
  /** Every try is spent, and the device is online. */
  over: boolean;
  /** It is over, and the paper is on its way back down. */
  leaving: boolean;
  retry: () => void;
}) {
  const [joke] = useState(() => ANTENNA_JOKES[turn++ % ANTENNA_JOKES.length]);
  const head = silent
    ? 'Not reaching you'
    : trying
      ? 'Signal lost. Trying again'
      : lost
        ? 'Signal lost'
        : 'It would not start';
  return (
    <Paper
      className="player-gone"
      title={head}
      aria-live="polite"
      inert={leaving}
      data-leaving={leaving || undefined}
    >
      {silent ? (
        <p className="player-joke">
          Some stations choose where they can be heard, so it is likely your location or your VPN.
          Or it is just having a bad day. Try another station.
        </p>
      ) : over ? (
        <p className="player-joke">
          Just turned on a VPN? That may be why. Some stations choose where they can be heard.
        </p>
      ) : /* Only a station on the air itself can be caught; an older server does not say. */
      lost && !abroad && station.look?.signal === true ? (
        <p className="player-joke">{joke}</p>
      ) : null}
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
