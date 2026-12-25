// The signal map (#77, redrawn in #434): every station a fine dot at its true city on a real map of the
// country, a thin line to its screensaver face and its letters, to tune to it (#365). Rings go out from
// the one that plays, and its route runs to the glowing dot that is the listener. It lays out from
// the room it is given: on a phone in the middle of what the screen has left, over the now-playing strip and the key
// to Last 10.
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deviceWord,
  type OnAir,
  type StationRow,
  sounds,
  soundWord,
  UNREACHABLE,
  useOnAir,
} from '../../api';
import { KeyLink, Last10Icon, Panel, stationMark, stationStyle } from '../../theme';
// The strip under the map is the deck's own (#71), used as it is.
import { showsListeners } from '../keys/what';
import { FaceIcon } from '../screensaver/FaceIcon';
// The faces are the screensaver's own, hats and all: one added there is on the map too (#365).
import { StationFace } from '../screensaver/faces/StationFace';
import Strip from '../strip';
import { type Atlas, type Home, KEY_ROOM, layAtlas, type Site } from './atlas';
import './map.css';
import { Bottle, Message } from './Bottle';
import { dress, numberWide } from './dressing';
import type { Point } from './geo';
import { kept } from './kept';
import { Land } from './Land';
import { useBox, wideFor } from './measure';
import { routeLine, tuneName } from './words';
import { You } from './You';

/**
 * The station a switch is underway to, if any: the house's switch, or this phone opening a stream.
 * A phone stream that stops to buffer is loading too, but nobody is tuning, so it does not count.
 */
function useTuningSlot({ place, switching, phone, cast, stations }: OnAir): number | null {
  const settled = useRef(phone.status === 'playing' ? phone.slot : null);
  useEffect(() => {
    if (phone.status === 'playing') settled.current = phone.slot;
    else if (phone.status !== 'loading') settled.current = null;
  }, [phone.status, phone.slot]);
  if (place === 'house') return switching?.slot ?? null;
  if (place === 'tv') {
    return cast.status === 'tuning' ? (stations.find((s) => s.tuning)?.slot ?? null) : null;
  }
  return phone.status === 'loading' && phone.slot !== settled.current ? phone.slot : null;
}

// The last few pictures, so opening the screen again costs nothing on a slow phone.
const drawn = kept<Atlas>();
/** The country alone, until the drawing is measured. */
const NOBODY = '[[],null]';

/** The picture for these places (the stations' and the listener's, as one string) at this width. */
const pictureFor = (places: string, wide: number): Atlas =>
  drawn(`${wide} ${places}`, () => {
    const [sites, home] = JSON.parse(places) as [Site[], Home];
    return layAtlas(sites, home, wide);
  });

const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;

/** The route from a city to the listener, bowed a little to the north. */
const arc = (from: Point, to: Point) =>
  `M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - Math.abs(from.x - to.x) * 0.16 - 10} ${to.x} ${to.y}`;

export interface MapScreenProps {
  /**
   * Beside the deck, on a wide window. Say nothing to a screen reader on a change (the light and
   * the strip already do), and leave out the key to Last 10, which the deck has.
   */
  quiet?: boolean;
}

export default function MapScreen({ quiet = false }: MapScreenProps) {
  const onAir = useOnAir();
  const {
    stations,
    playing: held,
    mode,
    switching,
    place,
    listener,
    ready,
    connection,
    publicSite,
    actions,
  } = onAir;

  const [reading, setReading] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const putBack = useCallback(() => {
    setReading(false);
    // The bottle is under the paper until the next draw.
    requestAnimationFrame(() => screen.current?.querySelector<HTMLElement>('.map-bottle')?.focus());
  }, []);

  const tuningSlot = useTuningSlot(onAir);
  // A station waiting for its first tap (#297) has no route and no rings.
  const playing = held && sounds(held) ? held : null;
  const tuning = stations.find((s) => s.slot === tuningSlot) ?? null;
  const focus = tuning ?? playing;

  // The picture depends only on where things are, so it holds still while songs and states change.
  const places = JSON.stringify([
    stations.flatMap((s): Site[] =>
      s.look ? [{ id: String(s.slot), lat: s.look.lat, lon: s.look.lon }] : [],
    ),
    listener ? { lat: listener.lat, lon: listener.lon } : null,
  ]);
  // Laid out for a stepped width; names and numbers are then placed by its real pixels.
  const [stage, box] = useBox();
  const wide = wideFor(box?.width ?? 0);
  const { pins, you, land, height } = pictureFor(box ? places : NOBODY, wide);

  const placed = stations.flatMap((st) => {
    const spot = pins.get(String(st.slot));
    return spot ? [{ st, spot }] : [];
  });
  const focusSpot = focus ? pins.get(String(focus.slot)) : undefined;
  // In CSS pixels, for where each name and listener number goes. The panel's padding is room too.
  const px = box?.width ? box.width / wide : 1;
  // Finding room is work, and this draws again at every poll: only what it reads starts it again.
  const wanted = JSON.stringify([
    placed.map(({ st, spot }) => ({
      id: String(st.slot),
      x: spot.chip.x * px,
      y: spot.chip.y * px,
      big: sounds(st) || st.slot === tuningSlot,
      mark: stationMark(st.name),
      count: showsListeners(st) ? st.listeners : null,
    })),
    { left: -3, top: -3, right: wide * px + 3, bottom: height * px + 3 },
    [
      {
        left: 0,
        top: height * px - KEY_ROOM.height,
        right: KEY_ROOM.width,
        bottom: height * px,
      },
    ],
  ]);
  const dressed = useMemo(() => {
    const [chips, room, blocked] = JSON.parse(wanted) as Parameters<typeof dress>;
    return dress(chips, room, blocked);
  }, [wanted]);

  const busy = mode === 'house' && switching !== null;
  const tune = (st: StationRow) => {
    // The same rules and words as the keys (#70): one switch at a time, and say why not.
    if (busy && switching) {
      if (switching.slot !== st.slot) actions.toast(`Switching to ${switching.name}`, 'warn');
      return;
    }
    if (!st.canPlay) {
      actions.toast(
        mode === 'house'
          ? 'The speakers are off or not answering'
          : `No stream to play for ${st.name} on this ${deviceWord()}`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  if (!stations.length) {
    return (
      <div className="map">
        <p className="map-words" aria-live="polite">
          {ready && connection === 'down'
            ? publicSite
              ? UNREACHABLE
              : 'Dashboard server not reachable.'
            : 'Loading the map...'}
        </p>
      </div>
    );
  }

  const to = soundWord(place);
  const off = Boolean(you?.off);

  return (
    <div className="map" ref={screen}>
      <Panel tone="panel" className="map-panel" inert={reading}>
        <div
          className="map-room"
          style={
            {
              '--map-shape': height / wide,
            } as CSSProperties
          }
        >
          <div className="map-stage" ref={stage} data-off={you?.off ?? undefined}>
            <svg
              className="map-drawing"
              viewBox={`0 0 ${wide} ${height}`}
              role="img"
              aria-label="Map of the United States with every station pinned at its city"
            >
              <Land land={{ x: land.x, y: land.y, kx: land.k, ky: land.k }} letters>
                {/* Only a station that is really on air throws rings. */}
                {playing && !tuning && focusSpot ? (
                  <g
                    className="map-rings"
                    data-rings={playing.slot}
                    style={stationStyle(playing.look)}
                  >
                    {[0, 1, 2].map((ring) => (
                      <circle
                        key={ring}
                        cx={focusSpot.pin.x}
                        cy={focusSpot.pin.y}
                        r={wide * 0.32}
                      />
                    ))}
                  </g>
                ) : null}
              </Land>

              {you && focus && focusSpot ? (
                // A new station is a new element, so the route draws itself again.
                <g
                  key={focus.slot}
                  className="map-route"
                  style={stationStyle(focus.look)}
                  data-state={tuning ? 'tuning' : 'playing'}
                  data-to={focus.slot}
                >
                  <path className="map-route-casing" pathLength={100} d={arc(focusSpot.pin, you)} />
                  <path className="map-route-signal" d={arc(focusSpot.pin, you)} />
                </g>
              ) : null}

              {placed.map(({ st, spot }) => (
                <path
                  key={st.slot}
                  className="map-leader"
                  d={`M${spot.pin.x} ${spot.pin.y}${spot.bend ? `L${spot.bend.x} ${spot.bend.y}` : ''}L${spot.chip.x} ${spot.chip.y}`}
                />
              ))}
              {placed.map(({ st, spot }) => (
                <circle
                  key={st.slot}
                  className="map-pin"
                  data-pin={st.slot}
                  style={stationStyle(st.look)}
                  cx={spot.pin.x}
                  cy={spot.pin.y}
                  r={3.5}
                />
              ))}
            </svg>

            {you ? (
              <You
                you={you}
                city={listener?.city}
                wide={wide}
                height={height}
                live={tuning ? null : playing}
              />
            ) : null}

            {/* Before the chips in the page, so that a chip over it is the one tapped. */}
            {publicSite ? null : <Bottle onOpen={() => setReading(true)} />}

            {placed.map(({ st, spot }) => {
              const dress = dressed.get(String(st.slot));
              const number = dress?.number;
              return (
                <button
                  key={st.slot}
                  type="button"
                  className="map-chip"
                  style={{
                    ...stationStyle(st.look),
                    left: percent(spot.chip.x, wide),
                    top: percent(spot.chip.y, height),
                  }}
                  data-chip={st.slot}
                  data-state={st.slot === tuningSlot ? 'tuning' : sounds(st) ? 'playing' : 'idle'}
                  aria-label={tuneName(st)}
                  aria-pressed={sounds(st)}
                  // Washed out only when it truly cannot play. While another switch is underway a
                  // chip looks as it did, and a tap says why it waits (as the keys do).
                  aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
                  onClick={() => tune(st)}
                >
                  <span className="map-chip-face" aria-hidden="true">
                    <span className="map-chip-ring" />
                    <StationFace
                      station={st}
                      // Only the station on air sings, and not while another is being tuned in.
                      singing={sounds(st) && !tuning}
                      still={false}
                    />
                  </span>
                  <span
                    className="map-chip-tag"
                    style={dress?.shift ? { marginLeft: dress.shift } : undefined}
                    aria-hidden="true"
                  >
                    {stationMark(st.name)}
                  </span>
                  {showsListeners(st) ? (
                    <span
                      className="map-count"
                      // from the button's corner; its middle, 20 px in, is the face's
                      style={
                        number
                          ? {
                              left: 20 + number.x,
                              top: 20 + number.y,
                              width: numberWide(st.listeners),
                            }
                          : undefined
                      }
                      aria-hidden="true"
                    >
                      {st.listeners}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <KeyLink className="map-saver" depth="low" flush href="#/screensaver">
              <FaceIcon />
              Screensaver
            </KeyLink>
          </div>
        </div>
      </Panel>

      <div className="map-words" inert={reading} data-off={off ? 'true' : undefined}>
        {/* Read out when it changes. */}
        <p aria-live={quiet ? 'off' : 'polite'}>
          {routeLine({
            station: focus,
            tuning: tuning !== null,
            to,
            listener,
            off,
          })}
        </p>
      </div>

      {/* The same facts in words, for those who cannot use the drawing. */}
      <ul className="visually-hidden" aria-label="Every station and its city">
        {stations.map((st) => (
          <li key={st.slot}>
            {st.name}, {st.city || 'city unknown'}
          </li>
        ))}
      </ul>

      <div className="map-strip" inert={reading}>
        {/* The Screensaver key is on the map above. */}
        <Strip saverKey={false} />
      </div>

      {quiet ? null : (
        <KeyLink
          className="map-last10"
          inert={reading}
          depth="low"
          // Its station's while the house switches to one, as the strip's own link is.
          href={tuning ? `#/last10/${tuning.slot}` : '#/last10'}
        >
          <Last10Icon size={20} />
          Last 10
        </KeyLink>
      )}

      {reading && !publicSite ? <Message onClose={putBack} /> : null}
    </div>
  );
}
