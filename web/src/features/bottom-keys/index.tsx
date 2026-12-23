// The keys along the bottom of the deck (screen A, issue #73): Last 10, Save, Share, Guide, Stop.
// The public site has no saved songs, so no Save key there: four keys share the row (#186).
//
// The default export is the row the shell mounts. `SaveButton` and `ShareButton` are the very same
// Save and Share keys, for the Last 10 sheet (#74) and the Saved songs screen:
//
//   import { SaveButton, ShareButton } from '../bottom-keys';
//
//   <SaveButton size="row" song={entry} />           // a history entry or a saved song
//   <ShareButton size="row" song={entry} />
//   <SaveButton song={playing} station={playing.name} />   // a station's row has no `station`
//
// `SaveButton` draws nothing on the public site, wherever it is put.
//
// Both take the same props (`SongButtonProps`):
//
//   song       { title?, artist?, album?, station?, kind?, note? } or null. With no song (null, a
//              programme, a feed with a note or no title) the key is washed out, sends nothing, and
//              its accessible name says why.
//   station    The station's name, when `song` does not carry it. It wins over `song.station`.
//   size       'deck' (default): 46 px high, icon over SAVE or SHARE, as wide as its parent gives.
//              'row': a 44 by 40 px icon key for a list row, with 5 px of side below it.
//   className  Added to the key, for a parent to place it.
//   onCopied   ShareButton only: the link went to the clipboard.
//
// They read and write through `useOnAir()`, so every copy of a song's Save key shows the same
// state (SAVING while it is sent, then SAVED), and every message is the store's one toast. Share
// draws its own "copy it by hand" box when nothing else could share or copy.
import './bottom-keys.css';
import { useOnAir } from '../../api';
import { useHashRoute } from '../../shell/useHashRoute';
import { closeSheet } from '../../shell/useScreenNav';
import { GuideIcon, Key, KeyLink, Last10Icon, StopIcon } from '../../theme';
import { SaveButton } from './SaveButton';
import { ShareButton } from './ShareButton';

export { SaveButton } from './SaveButton';
export { ShareButton } from './ShareButton';
export type { KeyedSong, SongButtonProps } from './song';

/**
 * Is there truly nothing to stop? Only then does Stop fade (like Save and Share with no song).
 * Any doubt keeps it lit: something playing, a switch or a tuning underway, this phone still
 * connecting, a Stop being sent, and every moment the page is not sure (the first answer not in
 * yet, the server not answering, an answer that is old).
 */
export function nothingToStop(o: ReturnType<typeof useOnAir>): boolean {
  const sure = o.ready && o.connection === 'ok' && !o.refreshing;
  const busy = o.stations.some((s) => s.playing || s.tuning);
  return (
    sure &&
    !o.canStop &&
    !o.stopping &&
    !o.playing &&
    !o.switching &&
    !o.starting &&
    !o.houseLive &&
    !o.phoneLive &&
    !busy
  );
}

export default function BottomKeys() {
  const onAir = useOnAir();
  const { playing, stopping, actions } = onAir;
  const faded = nothingToStop(onAir);
  // Beside the deck (a wide window) the list stays open while the deck is used, and this key takes
  // it away again. On a phone the sheet covers the key.
  const listed = useHashRoute().name === 'last10';
  return (
    <div className="bottom-keys">
      <KeyLink
        className="bk-last10"
        href="#/last10"
        aria-label="Last 10"
        aria-expanded={listed}
        data-pressed={listed ? 'true' : undefined}
        stack
        font="label"
        onClick={(event) => {
          if (!listed) return;
          event.preventDefault();
          closeSheet();
        }}
      >
        <Last10Icon />
        <span>LAST 10</span>
      </KeyLink>
      <SaveButton song={playing} station={playing?.name} />
      <ShareButton song={playing} station={playing?.name} />
      <KeyLink
        className="bk-guide"
        tone="teal"
        href="#/guide"
        aria-label="Guide"
        stack
        font="label"
      >
        <GuideIcon />
        <span>GUIDE</span>
      </KeyLink>
      {/* Faded when there is nothing to stop, and it still sends if pressed: the page's news can
          be 30 s old, so a Stop is never made impossible to press. */}
      <Key
        className="bk-stop"
        tone="red"
        aria-label="Stop"
        stack
        font="label"
        latched={stopping ? true : undefined}
        aria-disabled={faded || undefined}
        aria-busy={stopping || undefined}
        onClick={() => void actions.stop()}
      >
        <StopIcon />
        <span>STOP</span>
      </Key>
    </div>
  );
}
