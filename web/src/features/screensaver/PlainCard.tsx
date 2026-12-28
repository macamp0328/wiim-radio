// What a TV shows when it cannot show the screensaver (#482): station, song and cover on a still page.
// It is for a browser too old for the screensaver (needs.ts), and for any TV on which drawing the
// screensaver failed, so that the screen is never empty while the sound plays.
//
// It may use only what Chrome 90 has, in this file and in plain.css: no `.at()`, no oklch(),
// color-mix(), round(), container queries, :has(), translate or dvh. A station's colour therefore
// comes from `plainColour` (theme/station.ts).
//
// It does not animate. It does step a few pixels every two minutes, as the screensaver does, so that
// a TV left on it all day does not burn it in.
import { type ReactNode, useState } from 'react';
import { isSong, safeHref, sounds, useOnAir } from '../../api';
import { stationMark } from '../../theme/mark';
import { plainColour } from '../../theme/station';
import { usePicture } from '../../theme/usePicture';
import { coverOf, missed } from '../strip/cover';
import type { TvLook } from './index';
import './plain.css';
import { TV_DRIFT, useDrift } from './timers';
import { headline, titleSize } from './words';

/** The station's logo on white, with its letters until the picture can be painted. */
function Logo({ name, src }: { name: string; src: string | null }) {
  const { ready, failed, img } = usePicture(src);
  return (
    <div className="plain-logo">
      {ready ? null : <span>{stationMark(name)}</span>}
      {src && !failed ? <img src={src} alt="" hidden={!ready} {...img} /> : null}
    </div>
  );
}

export function PlainCard({ look }: { look: TvLook }) {
  const onAir = useOnAir();
  const { stations, playing: latched } = onAir;
  const [x, y] = useDrift(TV_DRIFT);
  // A cover that did not come: draw again, for the feed's own copy or for none.
  const [, setLost] = useState(0);

  // As the screensaver has it: a station held without a sound shows no song.
  const tuned = stations.find((s) => s.tuning) ?? null;
  const onNow = !tuned && !look.title && latched && sounds(latched) ? latched : null;
  const title = look.title ?? headline(onAir, tuned !== null, onNow);
  const artist = onNow && isSong(onNow) ? (onNow.artist ?? '') : '';
  const cover = coverOf(onNow);
  const station = look.station;

  let picture: ReactNode = null;
  if (station) {
    picture = (
      <div className="plain-picture" style={{ background: plainColour(station.look) }}>
        <Logo key={station.name} name={station.name} src={safeHref(station.logo)} />
        {cover ? (
          <img
            key={cover.src}
            className="plain-cover"
            src={cover.src}
            alt=""
            onError={(event) => {
              missed(cover);
              // The feed's own copy failed too: leave the logo to be seen.
              if (!cover.larger) event.currentTarget.hidden = true;
              else setLost((n) => n + 1);
            }}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="plain">
      <div className="plain-page" style={{ transform: `translate(${x}px, ${y}px)` }}>
        {picture}
        <div className="plain-words" data-alone={station ? undefined : 'true'}>
          {station ? (
            <>
              <p className="plain-station" style={{ borderColor: plainColour(station.look) }}>
                {station.name}
              </p>
              <p className="plain-city">{station.city}</p>
            </>
          ) : null}
          <p className="plain-title" data-size={titleSize(title)}>
            {title}
          </p>
          {artist ? <p className="plain-artist">{artist}</p> : null}
          {look.hint ? <p className="plain-hint">{look.hint}</p> : null}
        </div>
      </div>
    </div>
  );
}
