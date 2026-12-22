// The signal map (#77, screen G): every station pinned at its city on a flat drawing of the
// country, a chip for each to tune to it, rings and the local time for the one that plays, and the
// route from it to the listener. The same piece sits full screen on a phone and in the side panel
// of a wide window; it lays out from the room it is given.
import { useEffect, useId, useMemo, useRef } from 'react';
import {
  type Mode,
  type PhoneState,
  type StationRow,
  type Switching,
  useOnAir,
  useServerClock,
} from '../../api';
import { KeyLink, Panel, stationMark, stationStyle } from '../../theme';
// The strip under the map is the deck's own (#71), used as it is.
import Strip from '../strip';
// So is the list of songs under that: the side panel's own.
import { JustPlayed } from '../wide/JustPlayed';
import { LAKE, MAP_HEIGHT, MAP_WIDTH, MERIDIANS, OUTLINE_PATH, PARALLELS } from './geo';
import './map.css';
import { useUnit } from './measure';
import { chipSizes, type Layout, layOut, routePath, type Site } from './spread';
import { routeLine, timeIn, timeLine, zoneKey, zonePills } from './words';

/**
 * The station a switch is underway to, if any: the house's switch, or this phone opening a stream.
 * A phone stream that stops to buffer is loading too, but nobody is tuning, so it does not count.
 */
function useTuningSlot(mode: Mode, switching: Switching | null, phone: PhoneState): number | null {
  const settled = useRef(phone.status === 'playing' ? phone.slot : null);
  useEffect(() => {
    if (phone.status === 'playing') settled.current = phone.slot;
    else if (phone.status !== 'loading') settled.current = null;
  }, [phone.status, phone.slot]);
  if (mode === 'house') return switching?.slot ?? null;
  return phone.status === 'loading' && phone.slot !== settled.current ? phone.slot : null;
}

type Home = { lat: number; lon: number } | null;

// The last few pictures, so opening the screen again costs nothing on a slow phone.
const drawn = new Map<string, Layout>();

/** The picture for these places (the stations' and the listener's, as one string) at this size. */
function pictureFor(places: string, unit: number): Layout {
  const key = `${unit} ${places}`;
  let picture = drawn.get(key);
  if (!picture) {
    const [sites, home] = JSON.parse(places) as [Site[], Home];
    picture = layOut(sites, home, chipSizes(unit));
    drawn.set(key, picture);
    if (drawn.size > 8) drawn.delete(drawn.keys().next().value as string);
  }
  return picture;
}

const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;

export interface MapScreenProps {
  /**
   * Say nothing to a screen reader on a change: beside the deck, on a wide window, the light and
   * the strip already do. "Just played" is left to the side panel too, which draws it itself.
   */
  quiet?: boolean;
}

export default function MapScreen({ quiet = false }: MapScreenProps) {
  const { stations, playing, mode, switching, phone, listener, ready, connection, actions } =
    useOnAir();
  const now = useServerClock(5000);
  const clip = useId();

  const tuningSlot = useTuningSlot(mode, switching, phone);
  const tuning = stations.find((s) => s.slot === tuningSlot) ?? null;
  const focus = tuning ?? playing;

  // The picture depends only on where things are, so it holds still while songs and states change.
  const places = JSON.stringify([
    stations.flatMap((s): Site[] =>
      s.look ? [{ id: String(s.slot), lat: s.look.lat, lon: s.look.lon }] : [],
    ),
    listener ? { lat: listener.lat, lon: listener.lon } : null,
  ]);
  const [stage, unit] = useUnit();
  const { house, spots, top, height } = useMemo(() => pictureFor(places, unit), [places, unit]);

  const placed = stations.flatMap((st) => {
    const spot = spots.get(String(st.slot));
    return spot ? [{ st, spot }] : [];
  });
  const focusSpot = focus ? spots.get(String(focus.slot)) : undefined;
  const times = new Map(
    stations.map((s) => [s.slot, s.look ? timeIn(s.look.zone, now) : null] as const),
  );
  const focusTime = focus ? (times.get(focus.slot) ?? null) : null;
  const here = -new Date(now * 1000).getTimezoneOffset();
  const pills = zonePills(
    stations.flatMap((s) => (s.look ? [s.look.zone] : [])),
    now,
  );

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
          : `No stream to play for ${st.name} on this phone`,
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
            ? 'Dashboard server not reachable.'
            : 'Loading the map...'}
        </p>
      </div>
    );
  }

  const to = mode === 'phone' ? 'phone' : 'house';
  // Off the drawing there is little room at the edge: the caption below says where.
  const homeWords = house?.off ? 'Far off' : `Your ${to}`;

  const map = (
    <div className="map">
      <Panel tone="panel" className="map-panel">
        <div className="map-stage" ref={stage}>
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
              <path key={x} className="map-grid" d={`M${x} 8V${MAP_HEIGHT - 46}`} />
            ))}
            {PARALLELS.map((y) => (
              <path key={y} className="map-grid" d={`M4 ${y}H${MAP_WIDTH - 4}`} />
            ))}
            <path className="map-land" d={OUTLINE_PATH} />
            <ellipse className="map-lake" {...LAKE} />

            {house
              ? placed.map(({ st, spot }) => (
                  <path
                    key={st.slot}
                    className="map-faint"
                    stroke={st.look ? `oklch(0.55 0.16 ${st.look.hue})` : 'var(--led-off)'}
                    d={routePath(spot.pin, house)}
                  />
                ))
              : null}

            {house && focus && focusSpot ? (
              // A new station is a new element, so the route draws itself again.
              <g
                key={focus.slot}
                className="map-route"
                data-state={tuning ? 'tuning' : 'playing'}
                data-to={focus.slot}
              >
                <path
                  className="map-route-casing"
                  pathLength={100}
                  d={routePath(focusSpot.pin, house)}
                />
                <path className="map-route-signal" d={routePath(focusSpot.pin, house)} />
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
                <path
                  className="map-house"
                  transform={`translate(${house.x} ${house.y + 2})`}
                  d="M-11 2L0 -9L11 2V12H-11Z"
                />
                <rect className="map-door" x={house.x - 3} y={house.y + 6} width={6} height={8} />
                <text
                  className="map-label"
                  x={house.labelX}
                  y={house.above ? house.y - 14 : house.y + 27}
                >
                  {homeWords}
                </text>
              </g>
            ) : null}
          </svg>

          {placed.map(({ st, spot }) => (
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
              data-state={st.slot === tuningSlot ? 'tuning' : st.playing ? 'playing' : 'idle'}
              aria-label={`Tune ${st.name}${st.city ? `, ${st.city}` : ''}`}
              aria-pressed={st.playing}
              // Washed out only when it truly cannot play. While another switch is underway a
              // chip looks as it did, and a tap says why it waits (as the keys do).
              aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
              onClick={() => tune(st)}
            >
              <span className="map-chip-face" aria-hidden="true">
                {stationMark(st.name)}
              </span>
            </button>
          ))}

          <KeyLink className="map-saver" tone="pink" depth="low" flush href="#/screensaver">
            Screensaver
          </KeyLink>
        </div>
      </Panel>

      <ul className="map-zones" aria-label="Time zones">
        {pills.map((pill) => {
          const on = focusTime !== null && zoneKey(focusTime) === pill.key;
          return (
            <li key={pill.key} aria-current={on ? 'true' : undefined}>
              {pill.label} {pill.time}
            </li>
          );
        })}
      </ul>

      <div className="map-words">
        {/* Read out when it changes: a new station, not the passing minutes below. */}
        <p aria-live={quiet ? 'off' : 'polite'}>
          {routeLine({
            station: focus,
            tuning: tuning !== null,
            to,
            listener,
            off: house?.off ?? false,
          })}
        </p>
        {focusTime ? <p>{timeLine(focusTime, here)}</p> : null}
      </div>

      {/* The same facts in words, for those who cannot use the drawing. */}
      <ul className="visually-hidden" aria-label="Every station, its city and the time there">
        {stations.map((st) => {
          const t = times.get(st.slot);
          return (
            <li key={st.slot}>
              {st.name}, {st.city || 'city unknown'}
              {t ? `, ${t.time} ${t.period}` : ''}
            </li>
          );
        })}
      </ul>

      <div className="map-strip">
        <Strip />
      </div>
    </div>
  );

  if (quiet) return map;
  return (
    <>
      {map}
      <div className="map-played">
        <JustPlayed />
      </div>
    </>
  );
}
