import { useEffect, useId } from 'react';
import { askVolume, type Device, leaderOf, needsLook, stateOf, useOnAir } from '../../api';
import { useHashRoute } from '../../shell/useHashRoute';
import {
  HeartIcon,
  KeyLink,
  Led,
  LinkRow,
  MapIcon,
  MoreIcon,
  Panel,
  StatusIcon,
} from '../../theme';
import { ChangesRow } from '../changes';
import { FiguresRow } from '../figures';
import { SizeRow } from '../keys';
import { KnobIcon } from '../knobs/icons';
import { knobsShown } from '../knobs/shown';
import { FaceIcon } from '../screensaver/FaceIcon';
import { StationsIcon } from '../stations/StationsIcon';
import { ROW as THE_STATIONS } from '../stations/words';
import { WelcomeRow } from '../welcome';
import { CastRow } from './CastRow';
import { EvenRow } from './EvenRow';
import './more.css';
import { SoundsRow } from './SoundsRow';
import { savedLine, streamersLine } from './words';

// More, "round the back" (#76, screen F): the rows that lead to everything that would distract
// from listening. The shell draws the frame, the heading and the back crumb; this draws the rows.
// The two knobs head the list where they are shown (#275), and then the screensaver's row (#192). A streamer that needs a look is flagged here as F draws it; Status says the rest and puts it right.
// The public site has no streamers and no saved songs: Status is a row like the others there (#186).
// The YouTube Music set-up has no row: it was clutter (#192).

/** Rows held for the streamers until the server has named them, so the page below stays put. */
const HELD = [0, 1, 2];

/** The way into Status, drawn as in F: who is there (amber for one that needs a look), then the key. */
function Streamers({ devices, note }: { devices: readonly Device[] | null; note: string }) {
  const title = useId();
  const leader = leaderOf(devices ?? undefined);
  return (
    <Panel className="more-streamers" aria-labelledby={title}>
      <h3 className="more-streamers-title" id={title}>
        Streamers
      </h3>
      <ul className="more-streamer-list">
        {(devices ?? []).map((d) => {
          const look = needsLook(d);
          return (
            <li className="more-streamer" key={d.ip}>
              <Led tone={!d.ok ? 'off' : look ? 'amber' : 'green'} />
              <span className="more-streamer-name">{d.name}</span>
              <span className="more-streamer-state" data-look={look ? 'true' : undefined}>
                {!d.ok ? 'off' : look || (stateOf(d, leader) === 'play' ? 'playing' : 'ready')}
              </span>
            </li>
          );
        })}
        {devices
          ? null
          : HELD.map((i) => <li className="more-streamer" key={i} aria-hidden="true" />)}
      </ul>
      <KeyLink className="more-status-key" href="#/status">
        <StatusIcon size={21} />
        Open the status page
      </KeyLink>
      <p className="more-note">{note}</p>
    </Panel>
  );
}

export default function More() {
  const { publicSite, devices, savedCount, saved, youtube, ready, connection, stations } =
    useOnAir();
  // Until the first answer the Mac's page is taken for the house.
  const answered = ready && (connection !== 'down' || stations.length > 0);
  return (
    <>
      {knobsShown(publicSite) ? (
        <LinkRow
          icon={<KnobIcon />}
          title="Round the back"
          sub="Two knobs. Who steps out?"
          href="#/knobs"
        />
      ) : null}
      <LinkRow
        icon={<FaceIcon />}
        title="Screensaver"
        sub="The song, a clock and faces, full screen"
        href="#/screensaver"
      />
      <CastRow />
      <LinkRow
        icon={<MapIcon size={24} />}
        title="Signal map"
        sub="Where the stations are"
        href="#/map"
      />
      <LinkRow icon={<StationsIcon />} {...THE_STATIONS} href="#/stations" />
      <ChangesRow />
      <SizeRow />
      <SoundsRow />
      {/* Only where the station plays on this device: in the house the streamers play. */}
      {publicSite ? <EvenRow /> : null}
      <FiguresRow />
      {publicSite ? (
        <LinkRow
          icon={<StatusIcon size={24} />}
          title="Status"
          sub="How each station is answering"
          href="#/status"
        />
      ) : (
        <Streamers
          devices={answered ? devices : null}
          note={
            answered
              ? streamersLine(devices)
              : ready
                ? 'Could not reach the radio'
                : 'Looking for the streamers...'
          }
        />
      )}
      {publicSite ? null : (
        <LinkRow
          icon={<HeartIcon size={24} />}
          title="Saved songs"
          sub={answered ? savedLine(savedCount, saved.data, youtube) : 'Every song you saved'}
          href="#/saved"
        />
      )}
      {/* The letter that a first visit gets (#571). */}
      {publicSite ? <WelcomeRow /> : null}
      {/* A page of its own (web/hosted/privacy.html), in a tab of its own: leaving this one would stop the radio. */}
      {publicSite ? (
        <a className="more-privacy" href="/privacy" target="_blank" rel="noopener">
          Privacy: no ads, nothing sold
        </a>
      ) : null}
    </>
  );
}

export { CastButton } from './CastButton';

// The More key in the header, right of the light (slot "more-key"). The shell mounts it by this fixed name. It has no dot and no badge, whatever the
// state, even when a streamer needs a look: only its spoken name knows which site it is on.
// Beside the open More of a wide window it stays down, and pressing it again closes More (#361):
// the shell takes the press of an expanded link as it does the back crumb's (useScreenNav).
export function MoreKey() {
  const { publicSite } = useOnAir();
  const open = useHashRoute().name === 'more';
  // Asked while the page loads, so that More opens with its rows where they will stay.
  useEffect(askVolume, []);
  const behind = publicSite ? 'the screensaver and status' : 'the screensaver and saved songs';
  return (
    <KeyLink
      className="more-key"
      depth="low"
      href={open ? '#/' : '#/more'}
      data-latched={open}
      aria-expanded={open}
      aria-label={`More: the map, ${behind}`}
      stack
    >
      <MoreIcon />
      <span>More</span>
    </KeyLink>
  );
}
