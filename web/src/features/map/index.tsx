// The signal map (#77, screen G): every station pinned at its city on a flat drawing of the
// country, its screensaver face and letters for each to tune to it (#365), rings for the one that plays, and the route from it to
// the listener. The same piece sits full screen on a phone and in the side panel
// of a wide window; it lays out from the room it is given. On a phone it takes the room the screen
// has left, over the now-playing strip and the key to Last 10.
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import { LAKE, MAP_WIDTH, MERIDIANS, OUTLINE_PATH, PARALLELS } from './geo';
import './map.css';
import { Bottle, Message } from './Bottle';
import { dress, numberWide } from './dressing';
import { spareFor, unitFor, useBox } from './measure';
import {
  chipSizes,
  ISLAND_LETTERS,
  KEY_ROOM,
  type Layout,
  layOut,
  roofOf,
  type Site,
} from './spread';
import { stringPath } from './strings';
import { useStrings } from './useStrings';
import { routeLine, tuneName } from './words';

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

type Home = { lat: number; lon: number } | null;

// The last few pictures, so opening the screen again costs nothing on a slow phone.
const drawn = new Map<string, Layout>();

/** The picture for these places (the stations' and the listener's, as one string) at this size. */
function pictureFor(places: string, unit: number, spare = 0): Layout {
  const key = `${unit} ${spare} ${places}`;
  let picture = drawn.get(key);
  if (!picture) {
    const [sites, home] = JSON.parse(places) as [Site[], Home];
    picture = layOut(sites, home, chipSizes(unit), spare);
    drawn.set(key, picture);
    if (drawn.size > 8) drawn.delete(drawn.keys().next().value as string);
  }
  return picture;
}

/** The bit of land under a house that is far off, from the middle of its shore. */
const ISLAND = 'M-24 2L-17 -5L-4 -7L11 -6L23 -1L18 5L2 7L-15 6Z';

const NO_STRINGS = new Map<string, never>();

const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;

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
  const clip = useId();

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
  // The room is measured, not the drawing in it: it is as tall as the screen lets it be, and never
  // shorter than the drawing would be by itself, so what is drawn cannot push it about.
  const [room, box] = useBox();
  // The drawing as it stands: names and numbers are placed by its real pixels, not the steps.
  const [stage, drawing] = useBox();
  const unit = unitFor(box.width);
  const natural = useMemo(() => pictureFor(places, unit).height, [places, unit]);
  const spare = spareFor(box.width, box.height, natural);
  const { house, spots, top, height } = useMemo(
    () => pictureFor(places, unit, spare),
    [places, unit, spare],
  );

  const placed = stations.flatMap((st) => {
    const spot = spots.get(String(st.slot));
    return spot ? [{ st, spot }] : [];
  });
  const focusSpot = focus ? spots.get(String(focus.slot)) : undefined;
  const roof = useMemo(() => house && roofOf(house), [house]);
  const ties = useMemo(
    () => new Map([...spots].map(([id, s]) => [id, [s.pin, roof ?? s.pin] as const])),
    [spots, roof],
  );
  const strings = useStrings({
    ties: roof ? ties : NO_STRINGS,
    onAir: playing && !tuning ? String(playing.slot) : null,
    top,
    height,
  });
  const stageRef = useCallback(
    (element: HTMLDivElement | null) => {
      strings(element);
      stage(element);
    },
    [strings, stage],
  );
  // In CSS pixels, for where each name and listener number goes. The panel's padding is room too.
  const px = drawing.width > 0 ? drawing.width / MAP_WIDTH : 1 / unit;
  // Finding room is work, and this draws again at every poll: only what it reads starts it again.
  const wanted = JSON.stringify([
    placed.map(({ st, spot }) => ({
      id: String(st.slot),
      x: spot.chip.x * px,
      y: (spot.chip.y - top) * px,
      big: sounds(st) || st.slot === tuningSlot,
      mark: stationMark(st.name),
      count: showsListeners(st) ? st.listeners : null,
    })),
    { left: -3, top: -3, right: MAP_WIDTH * px + 3, bottom: height * px + 3 },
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
  // Far off, the house is on an island of its own, under its city's name, cut to fit (the line
  // under the map says it whole).
  const city = listener?.city || 'Far off';
  const short =
    city.length > ISLAND_LETTERS ? `${city.slice(0, ISLAND_LETTERS - 1).trimEnd()}…` : city;
  const homeWords = house?.off ? short : `Your ${to}`;

  return (
    <div className="map" ref={screen}>
      <Panel tone="panel" className="map-panel" inert={reading}>
        <div
          className="map-room"
          ref={room}
          style={{ '--map-shape': natural / MAP_WIDTH } as CSSProperties}
        >
          <div className="map-stage" ref={stageRef}>
            <svg
              className="map-drawing"
              viewBox={`0 ${top} ${MAP_WIDTH} ${height}`}
              role="img"
              aria-label="Map of the United States with every station pinned at its city"
            >
              <defs>
                <clipPath id={clip}>
                  <path d={OUTLINE_PATH} />
                </clipPath>
              </defs>
              {MERIDIANS.map((x) => (
                <path key={x} className="map-grid" d={`M${x} ${top + 8}V${top + height - 8}`} />
              ))}
              {PARALLELS.map((y) => (
                <path key={y} className="map-grid" d={`M4 ${y}H${MAP_WIDTH - 4}`} />
              ))}
              <path className="map-land" d={OUTLINE_PATH} />
              <ellipse className="map-lake" {...LAKE} />

              {roof
                ? placed.map(({ st, spot }) => (
                    <path
                      key={st.slot}
                      className="map-faint"
                      data-string={st.slot}
                      stroke={st.look ? `oklch(0.55 0.16 ${st.look.hue})` : 'var(--led-off)'}
                      d={stringPath(spot.pin, roof)}
                    />
                  ))
                : null}

              {roof && focus && focusSpot ? (
                // A new station is a new element, so the route draws itself again.
                <g
                  key={focus.slot}
                  className="map-route"
                  style={stationStyle(focus.look)}
                  data-state={tuning ? 'tuning' : 'playing'}
                  data-to={focus.slot}
                >
                  <path
                    className="map-route-casing"
                    pathLength={100}
                    data-string={focus.slot}
                    d={stringPath(focusSpot.pin, roof)}
                  />
                  <path
                    className="map-route-signal"
                    data-string={focus.slot}
                    d={stringPath(focusSpot.pin, roof)}
                  />
                </g>
              ) : null}

              {placed.map(({ st, spot }) => (
                <path
                  key={st.slot}
                  className="map-leader"
                  d={`M${spot.chip.x} ${spot.chip.y}L${spot.pin.x} ${spot.pin.y}`}
                />
              ))}
              {placed.map(({ st, spot }) => (
                <circle
                  key={st.slot}
                  className="map-pin"
                  data-pin={st.slot}
                  cx={spot.pin.x}
                  cy={spot.pin.y}
                  r={2.75}
                />
              ))}

              {/* Only a station that is really on air throws rings. */}
              {playing && !tuning && focusSpot ? (
                <g clipPath={`url(#${clip})`} style={stationStyle(playing.look)}>
                  <g className="map-rings" data-rings={playing.slot}>
                    <circle cx={focusSpot.pin.x} cy={focusSpot.pin.y} r={13} />
                    <circle cx={focusSpot.pin.x} cy={focusSpot.pin.y} r={13} />
                  </g>
                </g>
              ) : null}

              {house ? (
                <g className="map-home" data-off={house.off ? 'true' : undefined}>
                  {house.off ? (
                    <path
                      className="map-land map-island"
                      transform={`translate(${house.x} ${house.y + 12})`}
                      d={ISLAND}
                    />
                  ) : null}
                  {house.from ? (
                    // Where you really are, when the house stands aside from it to be clear.
                    <>
                      <path
                        className="map-leader"
                        d={`M${house.from.x} ${house.from.y}L${house.x} ${house.y}`}
                      />
                      <circle className="map-pin" cx={house.from.x} cy={house.from.y} r={2.5} />
                    </>
                  ) : null}
                  <path
                    className="map-house"
                    transform={`translate(${house.x} ${house.y + 2})`}
                    d="M-11 2L0 -9L11 2V12H-11Z"
                  />
                  <rect className="map-door" x={house.x - 3} y={house.y + 6} width={6} height={8} />
                  <text
                    className="map-label"
                    x={house.labelX}
                    y={house.y + (house.beside ? 6 : house.above ? -14 : house.island ? 31 : 27)}
                  >
                    {homeWords}
                  </text>
                </g>
              ) : null}
            </svg>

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
                    left: percent(spot.chip.x, MAP_WIDTH),
                    top: percent(spot.chip.y - top, height),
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

      <div className="map-words" inert={reading} data-off={house?.off ? 'true' : undefined}>
        {/* Read out when it changes. */}
        <p aria-live={quiet ? 'off' : 'polite'}>
          {routeLine({
            station: focus,
            tuning: tuning !== null,
            to,
            listener,
            off: house?.off ?? false,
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
