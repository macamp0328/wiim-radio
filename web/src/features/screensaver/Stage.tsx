// The screensaver's map: the country with every station a small face at its city, the playing one
// big and singing with rings and a sunburst pouring out of its city, and the listener's house with
// the route to it. Where everything goes is the signal map's own rule (`layOut`), used as it is.
import { type CSSProperties, useMemo } from 'react';
import { type Place, type SoundWord, type StationRow, sounds, wearsTree } from '../../api';
import { stationStyle } from '../../theme';
import { showsListeners } from '../keys/what';
import { countSides } from '../map/counts';
import { LAKE, MAP_WIDTH, OUTLINE, OUTLINE_PATH } from '../map/geo';
import { useUnit } from '../map/measure';
import {
  faceSizes,
  frameFor,
  houseBody,
  layOut,
  routePath,
  type Site,
  WORDS_HALF,
  wordsRect,
} from '../map/spread';
import { tuneName } from '../map/words';
import { Air } from './Air';
import { StationFace } from './faces/StationFace';
import { RISE_MS, SET_MS, Sleeve, type Turns } from './Sleeve';
import { type Sky, skyStyle } from './sky';

export interface StageProps {
  stations: readonly StationRow[];
  /** The station being tuned to, or the one playing: the sunburst's and the route's. */
  focus: StationRow | null;
  /** True while `focus` is being tuned: no rings and no singing yet. */
  tuning: boolean;
  listener: Place | null;
  /** "house", "TV", "phone" or "device": where the sound comes out, for the words by the house. */
  to: SoundWord;
  /** Nothing that moves ("reduce motion"). */
  still: boolean;
  /** The house is switching: a face that waits its turn looks as it did (as the map's chips do). */
  busy: boolean;
  /** The song's cover, which takes turns with the map. */
  turns: Turns;
  /** Over the listener now: it sets the scene when they change. */
  sky: Sky;
  onTune: (station: StationRow) => void;
}

const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;

export function Stage({
  stations,
  focus,
  tuning,
  listener,
  to,
  still,
  busy,
  turns,
  sky,
  onTune,
}: StageProps) {
  // The picture depends only on where things are, so it holds still while songs and states change.
  const places = JSON.stringify([
    stations.flatMap((s): Site[] =>
      s.look ? [{ id: String(s.slot), lat: s.look.lat, lon: s.look.lon }] : [],
    ),
    listener ? { lat: listener.lat, lon: listener.lon } : null,
  ]);
  const [stage, unit] = useUnit();
  const { spots, house, top, height } = useMemo(() => {
    const [sites, home] = JSON.parse(places) as [Site[], { lat: number; lon: number } | null];
    return layOut(sites, home, faceSizes(unit));
  }, [places, unit]);

  const placed = stations.flatMap((st) => {
    const spot = spots.get(String(st.slot));
    return spot ? [{ st, spot }] : [];
  });
  const spot = focus ? spots.get(String(focus.slot)) : undefined;
  // In CSS pixels, for where each listener number goes: the faces' own sizes (screensaver.css).
  const wide = MAP_WIDTH / unit;
  const sides = countSides(
    placed.map(({ st, spot: s }) => {
      const onAir = tuning ? Math.max(38, 0.12 * wide) : Math.max(32, 0.116 * wide);
      const half = (st.slot === focus?.slot ? onAir : Math.max(27, 0.08 * wide)) / 2;
      return {
        id: String(st.slot),
        x: s.chip.x / unit,
        y: (s.chip.y - top) / unit,
        half,
        in: half * 0.76 - 3,
        hat: wearsTree(st),
        count: showsListeners(st) ? st.listeners : null,
      };
    }),
    { left: -10, top: -10, right: wide + 10, bottom: height / unit + 10 },
    // no number on the house or its words
    house
      ? [houseBody(house), wordsRect(house, WORDS_HALF)].map((r) => ({
          left: r.left / unit,
          top: (r.top - top) / unit,
          right: r.right / unit,
          bottom: (r.bottom - top) / unit,
        }))
      : [],
  );
  const live = Boolean(focus) && !tuning;
  const outline = `polygon(${OUTLINE.map((p) => `${percent(p.x, MAP_WIDTH)} ${percent(p.y - top, height)}`).join(', ')})`;
  const at = spot
    ? { x: percent(spot.pin.x, MAP_WIDTH), y: percent(spot.pin.y - top, height) }
    : { x: '50%', y: '40%' };
  const box = `0 ${top} ${MAP_WIDTH} ${height}`;

  return (
    <div
      ref={stage}
      className="saver-stage"
      data-cover={turns.up ? 'up' : turns.changes ? 'down' : undefined}
      inert={turns.up}
      style={
        {
          // Its width comes from the usual height, never from the extra room a crowd was given:
          // the room depends on the width, and the two would chase each other.
          '--saver-ratio': MAP_WIDTH / frameFor(listener).height,
          aspectRatio: MAP_WIDTH / height,
          ...skyStyle(sky),
        } as CSSProperties
      }
    >
      <i
        className="saver-sun"
        aria-hidden="true"
        data-live={focus ? 'true' : undefined}
        style={{ left: at.x, top: at.y }}
      />
      <svg className="saver-drawing" viewBox={box} aria-hidden="true">
        <path className="saver-land" d={OUTLINE_PATH} />
      </svg>
      {spot && live && !still ? (
        <i
          className="saver-rings"
          aria-hidden="true"
          data-rings={focus?.slot}
          style={{ clipPath: outline, '--saver-x': at.x, '--saver-y': at.y } as CSSProperties}
        />
      ) : null}
      <svg
        className="saver-drawing"
        viewBox={box}
        role="img"
        aria-label="Map of the United States with a face at every station's city"
      >
        <path className="saver-coast" d={OUTLINE_PATH} />
        <ellipse className="saver-lake" {...LAKE} />
        {house && spot && focus ? (
          <g
            key={focus.slot}
            className="saver-route"
            style={stationStyle(focus.look)}
            data-state={tuning ? 'tuning' : 'playing'}
            data-to={focus.slot}
          >
            <path className="saver-route-casing" pathLength={100} d={routePath(spot.pin, house)} />
            <path className="saver-route-signal" d={routePath(spot.pin, house)} />
          </g>
        ) : null}
        {placed.map(({ st, spot: s }) => (
          <path
            key={st.slot}
            className="saver-leader"
            d={`M${s.chip.x} ${s.chip.y}L${s.pin.x} ${s.pin.y}`}
          />
        ))}
        {placed.map(({ st, spot: s }) => (
          <circle
            key={st.slot}
            className="saver-pin"
            data-pin={st.slot}
            cx={s.pin.x}
            cy={s.pin.y}
            r={2.5}
          />
        ))}
        {house ? (
          <g className="saver-home" data-off={house.off ? 'true' : undefined}>
            {house.from ? (
              <>
                <path
                  className="saver-leader"
                  d={`M${house.from.x} ${house.from.y}L${house.x} ${house.y}`}
                />
                <circle className="saver-pin" cx={house.from.x} cy={house.from.y} r={2.5} />
              </>
            ) : null}
            <path
              className="saver-house"
              transform={`translate(${house.x} ${house.y})`}
              d="M-10 2L0 -9L10 2V11H-10Z"
            />
            <rect className="saver-door" x={house.x - 3} y={house.y + 4} width={6} height={7} />
            <text x={house.labelX} y={house.y + (house.beside ? 6 : house.above ? -14 : 26)}>
              {house.off ? 'Far off' : `Your ${to}`}
            </text>
          </g>
        ) : null}
      </svg>

      {placed.map(({ st, spot: s }) => {
        const state = st.slot !== focus?.slot ? 'idle' : tuning ? 'tuning' : 'playing';
        return (
          <button
            key={st.slot}
            type="button"
            className="saver-spot"
            style={
              {
                ...stationStyle(st.look),
                left: percent(s.chip.x, MAP_WIDTH),
                top: percent(s.chip.y - top, height),
                // 0 in the east, where night and day both come from, to 1 in the west
                '--saver-west': Math.round(100 - (100 * s.chip.x) / MAP_WIDTH) / 100,
              } as CSSProperties
            }
            data-face={st.slot}
            data-state={state}
            aria-label={tuneName(st)}
            aria-pressed={sounds(st)}
            aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
            onClick={() => onTune(st)}
          >
            <StationFace station={st} singing={state === 'playing'} still={still} />
            {showsListeners(st) ? (
              <span
                className="saver-count"
                data-side={sides.get(String(st.slot))}
                aria-hidden="true"
              >
                {st.listeners}
              </span>
            ) : null}
          </button>
        );
      })}

      {spot && live && !still
        ? ['♪', '♫'].map((note) => (
            <span
              key={note}
              className="saver-note"
              aria-hidden="true"
              style={
                {
                  left: percent(spot.chip.x, MAP_WIDTH),
                  top: percent(spot.chip.y - top, height),
                  // Always towards the middle of the map, so it never leaves the window.
                  '--saver-way': spot.chip.x > MAP_WIDTH / 2 ? -1 : 1,
                } as CSSProperties
              }
            >
              {note}
            </span>
          ))
        : null}

      {turns.changes && !still ? (
        <Air
          key={turns.changes}
          sky={sky}
          change={turns.changes}
          ms={turns.up ? RISE_MS : SET_MS}
        />
      ) : null}
      <Sleeve key={turns.cover?.id} {...turns} sky={sky} />
    </div>
  );
}
