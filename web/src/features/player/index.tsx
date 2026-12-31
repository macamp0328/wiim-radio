import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Actions, deviceWord, useOnAir } from '../../api';
import { parseHash } from '../../shell/routes';
import { Key, Paper, usePresence } from '../../theme';
import { makeRoom } from '../keys/room';
import { ANTENNA_JOKES } from './antenna';
import { type Gone, goneFrom, goneToast, HEADS } from './gone';
import { bindActions, browserMediaSession, writeMetadata } from './mediaSession';
import { useLockPicture } from './picture';
import './player.css';
import { useTabTitle } from './tabTitle';

export interface PlayerProps {
  /** A screen lies over the deck, and so over the paper: the one toast says it instead. */
  covered?: boolean;
}

/**
 * The engine layer over the deck: no box of its own. The audio element itself lives in the data
 * layer (`createBrowserAudio`, driven by `actions.play` and `actions.stop` on the public site), so there is one speaker and one truth. This layer adds what the page around the audio
 * needs: the Media Session (lock screen and headset controls), the tab's title (the house's too,
 * tabTitle.ts) and what is said when the signal is gone. Play for a paused phone is in the strip,
 * where the paused thing is.
 */
export default function Player({ covered = false }: PlayerProps) {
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

  const gone = goneFrom(onAir);
  useSayGone(gone, covered, actions.toast);
  // Put away with Escape. The next failure, and the next try somebody asks for, has its paper again.
  const [away, setAway] = useState(false);
  const asked = gone?.asked ? gone.station.slot : null; // it stays so for all the tries of that run
  const [wasAsked, setWasAsked] = useState(asked);
  if (asked !== wasAsked) setWasAsked(asked);
  if (away && (!gone || (asked !== null && asked !== wasAsked))) setAway(false);
  const { shown, leaving } = usePresence(away ? null : gone, SINK_MS);
  return shown ? (
    <SignalGone
      {...shown}
      abroad={abroad}
      leaving={leaving}
      retry={() => void resumePhone()}
      putAway={() => setAway(true)}
    />
  ) : null;
}

/**
 * Says a failure in the toast where a screen covers the paper: once, not on each try. One the
 * listener saw begin on the deck is not told again. A try they asked for is the start of another.
 */
function useSayGone(gone: Gone | null, covered: boolean, toast: Actions['toast']): void {
  const said = useRef(false);
  const words = gone && !gone.asked ? goneToast(gone) : null;
  useEffect(() => {
    if (words === null) said.current = false;
    else if (!said.current) {
      said.current = true;
      if (covered) toast(words);
    }
  }, [words, covered, toast]);
}

/** `player-sink` in player.css. */
export const SINK_MS = 150;

/** What takes Escape before the paper does: a box that asks something, and the cover taped up large. */
const OVER_IT = '[role="dialog"], dialog[open], .strip-tap[aria-expanded="true"]';

/**
 * The station's key where it is in sight, or Stop, which always is. Never one under a screen that
 * covers them, and on the dial always Stop: a key that is given the keyboard there turns the dial, and
 * nothing that starts or stops may do that (#189).
 */
function deckKey(slot: number): HTMLElement | null {
  const key = document.querySelector<HTMLElement>(`.shell-tray .stkey[data-station="${slot}"]`);
  const tray = key?.closest('.keys-tray');
  const [a, b] = [key?.getBoundingClientRect(), tray?.getBoundingClientRect()];
  const seen =
    a && b && a.top >= b.top && a.bottom <= b.bottom && a.left >= b.left && a.right <= b.right;
  const to =
    seen && !tray?.matches('[data-dial]')
      ? key
      : document.querySelector<HTMLElement>('.shell-bottom .bk-stop');
  return to && !to.closest('[inert]') ? to : null;
}

/** Which joke is up: the next one each time the signal goes, for as long as the page lives. */
let turn = 0;

function SignalGone({
  station,
  how,
  spent,
  abroad,
  leaving,
  retry,
  putAway,
}: Gone & {
  /** Known to be outside the USA, where no antenna picks these stations up. */
  abroad: boolean;
  /** It is over, and the paper is on its way back down. */
  leaving: boolean;
  retry: () => void;
  putAway: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const { slot } = station;
  useLayoutEffect(() => {
    const paper = box.current;
    if (!paper) return;
    if (leaving) {
      // About to be out of reach. The keyboard goes on from the deck.
      if (paper.contains(document.activeElement)) deckKey(slot)?.focus({ preventScroll: true });
      return;
    }
    const tray = document.querySelector<HTMLElement>('.shell-tray .keys-grid');
    return tray ? makeRoom(tray, paper) : undefined;
  }, [leaving, slot]);
  const away = useRef(putAway);
  useEffect(() => {
    away.current = putAway;
  });
  useEffect(() => {
    if (leaving) return;
    // On the way down, so that one press does not also close a screen that is open beside the deck.
    const onKey = (event: KeyboardEvent) => {
      const paper = box.current;
      if (event.key !== 'Escape' || !paper || paper.closest('[inert]')) return;
      // What lies over the deck, or a screen beside it, goes first. On the paper itself, it is meant.
      const others =
        parseHash(window.location.hash).name !== 'deck' || document.querySelector(OVER_IT);
      if (others && !paper.contains(event.target as Element)) return;
      event.preventDefault();
      event.stopPropagation();
      away.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [leaving]);
  const [joke] = useState(() => ANTENNA_JOKES[turn++ % ANTENNA_JOKES.length]);
  return (
    <Paper
      ref={box}
      className="player-gone"
      title={how === 'trying' ? `${HEADS.trying}. Trying again` : HEADS[how]}
      aria-live="polite"
      inert={leaving}
      data-leaving={leaving || undefined}
    >
      {how === 'silent' ? (
        <p className="player-joke">
          Some stations choose where they can be heard, so it is likely your location or your VPN.
          Or it is just having a bad day. Try another station.
        </p>
      ) : spent ? (
        <p className="player-joke">
          Just turned on a VPN? That may be why. Some stations choose where they can be heard.
        </p>
      ) : /* Only a station on the air itself can be caught; an older server does not say. One the
             browser refused to start has its signal, so there is no joke to tell. */
      how !== 'refused' && !abroad && station.look?.signal === true ? (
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
