import { useId } from 'react';
import { type Device, needsLook, safeHref, useOnAir } from '../../api';
import {
  HeartIcon,
  KeyLink,
  Led,
  LinkRow,
  MapIcon,
  MoreIcon,
  NoteIcon,
  Panel,
  PhoneIcon,
  StatusIcon,
} from '../../theme';
import './more.css';
import { savedLine, streamersLine, youtubeLine } from './words';

// More, "round the back" (#76, screen F): the rows that lead to everything that would distract
// from listening. The shell draws the frame, the heading and the back crumb; this draws the rows.
// A streamer that needs a look is flagged here as F draws it; Status says the rest and puts it right.

/** The way into Status, drawn as in F: who is there (amber for one that needs a look), then the key. */
function Streamers({ devices }: { devices: readonly Device[] }) {
  const title = useId();
  return (
    <Panel className="more-streamers" aria-labelledby={title}>
      <h3 className="more-streamers-title" id={title}>
        Streamers
      </h3>
      <ul className="more-streamer-list">
        {devices.map((d) => {
          const look = needsLook(d);
          return (
            <li className="more-streamer" key={d.ip}>
              <Led tone={!d.ok ? 'off' : look ? 'amber' : 'green'} />
              <span className="more-streamer-name">{d.name}</span>
              <span className="more-streamer-state" data-look={look ? 'true' : undefined}>
                {!d.ok ? 'off' : look || (d.state === 'play' ? 'playing' : 'ready')}
              </span>
            </li>
          );
        })}
      </ul>
      <KeyLink className="more-status-key" href="#/status">
        <StatusIcon size={21} />
        Open the status page
      </KeyLink>
      <p className="more-note">{streamersLine(devices)}</p>
    </Panel>
  );
}

export default function More() {
  const { inHouse, devices, savedCount, saved, youtube } = useOnAir();
  // Today's own set-up page, on the server this page came from (decision 13: it is not rebuilt).
  const https = safeHref(new URL('/https', window.location.href).href);
  return (
    <>
      <LinkRow
        icon={<MapIcon size={24} />}
        title="Signal map"
        sub="Where the stations are, and the time there"
        href="#/map"
      />
      {inHouse ? <Streamers devices={devices} /> : null}
      <LinkRow
        icon={<HeartIcon size={24} />}
        title="Saved songs"
        sub={savedLine(savedCount, saved.data, youtube)}
        href="#/saved"
      />
      {inHouse && https ? (
        <LinkRow
          icon={<PhoneIcon size={24} />}
          title="Full screen and HTTPS"
          sub="Set this phone up to open On Air like an app"
          href={https}
        />
      ) : null}
      <LinkRow
        icon={<NoteIcon size={24} />}
        title="YouTube Music"
        sub={youtubeLine(youtube)}
        href="#/youtube"
      />
    </>
  );
}

// The More key in the header, between the light and the House or This phone switch (slot
// "more-key"). The shell mounts it by this fixed name. It reads nothing from the store on
// purpose: it has no dot and no badge, whatever the state, even when a streamer needs a look.
export function MoreKey() {
  return (
    <KeyLink
      className="more-key"
      depth="low"
      href="#/more"
      aria-label="More: the map, saved songs and set-up"
      stack
      font="label"
    >
      <MoreIcon />
      <span>MORE</span>
    </KeyLink>
  );
}
