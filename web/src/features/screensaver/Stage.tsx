// The screensaver's map: the country lying back, with every station's face on the kind of tower it
// really broadcasts from (#434), the playing one bigger and singing with rings going out from its city
// and a sunburst behind, and the route to the glowing dot that is the listener. Where everything goes
// is towers.ts, and what each stands on is air.ts.
import { type CSSProperties, type MouseEvent, type ReactNode, useCallback, useRef } from 'react';
import { type Place, type StationRow, sounds, wearsTree } from '../../api';
import { stationStyle } from '../../theme';
import { showsListeners } from '../keys/what';
import type { Home } from '../map/atlas';
import { countSides } from '../map/counts';
import { KM } from '../map/geo';
import { kept } from '../map/kept';
import { Land } from '../map/Land';
import { useBox, useLayoutWidth } from '../map/measure';
import { tuneName } from '../map/words';
import { You } from '../map/You';
import { airOf } from './air';
import { StationFace } from './faces/StationFace';
import { Sleeves, type Turns } from './Sleeve';
import { Sun } from './Sun';
import { type Sky, skyStyle } from './sky';
import { Tower } from './Tower';
import { faceOn, layTowers, STAGE_SHAPE, type Standing, type Towers } from './towers';

const drawn = kept<Towers>();
/** The country alone, until the stage is measured. */
const NOBODY = '[[],null]';

/** The picture for these places (the stations' and the listener's, as one string) at this width. */
const pictureFor = (places: string, wide: number): Towers =>
  drawn(`${wide} ${places}`, () => {
    const [stations, home] = JSON.parse(places) as [Standing[], Home];
    return layTowers(stations, home, wide);
  });

export interface StageProps {
  stations: readonly StationRow[];
  /** The station being tuned to, or the one playing: the sunburst's and the route's. */
  focus: StationRow | null;
  /** True while `focus` is being tuned: no rings and no singing yet. */
  tuning: boolean;
  /** The sunburst's colour, for `focus`. */
  tint: string | undefined;
  listener: Place | null;
  /** Nothing that moves ("reduce motion"). */
  still: boolean;
  /** The house is switching: a face that waits its turn looks as it did (as the map's chips do). */
  busy: boolean;
  /** The song's cover, which takes turns with the map. */
  turns: Turns;
  /** Over the listener now: the cover comes from it. */
  sky: Sky;
  /** Lies on the sunburst, behind the map. */
  weather: ReactNode;
  onTune: (station: StationRow) => void;
}

const percent = (v: number, of: number) => `${Math.round((v / of) * 10_000) / 100}%`;

export function Stage({
  stations,
  focus,
  tuning,
  tint,
  listener,
  still,
  busy,
  turns,
  sky,
  weather,
  onTune,
}: StageProps) {
  // The picture depends only on where things are, so it holds still while songs and states change.
  const places = JSON.stringify([
    stations.flatMap((s): Standing[] => {
      if (s.look?.lat === undefined || s.look.lon === undefined) return [];
      const { kind, shares, pin } = airOf(s.name);
      return [{ id: String(s.slot), lat: s.look.lat, lon: s.look.lon, kind, shares, pin }];
    }),
    listener ? { lat: listener.lat, lon: listener.lon } : null,
  ]);
  const [measure, box] = useBox();
  const root = useRef<HTMLDivElement | null>(null);
  const stage = useCallback(
    (element: HTMLDivElement | null) => {
      root.current = element;
      measure(element);
    },
    [measure],
  );
  const wide = useLayoutWidth(box?.width ?? null);
  const { masts, cities, you, land, height } = pictureFor(box ? places : NOBODY, wide);
  const face = faceOn(wide);

  const spots = new Map(masts.flatMap((m) => m.faces.map((f) => [f.id, f.at] as const)));
  const placed = stations.flatMap((st) => {
    const at = spots.get(String(st.slot));
    return at ? [{ st, at }] : [];
  });
  const spot = focus ? spots.get(String(focus.slot)) : undefined;
  const city = focus ? cities.get(String(focus.slot)) : undefined;
  const named = new Map(stations.map((s) => [String(s.slot), s]));
  // In CSS pixels, for where each listener number goes: the faces' own sizes (screensaver.css).
  const sides = countSides(
    placed.map(({ st, at }) => {
      const half = (st.slot === focus?.slot ? face * (tuning ? 1.36 : 1.28) : face) / 2;
      return {
        id: String(st.slot),
        ...at,
        half,
        in: half * 0.76 - 3,
        hat: wearsTree(st),
        count: showsListeners(st) ? st.listeners : null,
      };
    }),
    { left: -10, top: -10, right: wide + 10, bottom: height + 10 },
    you ? [{ left: you.x - 9, top: you.y - 9, right: you.x + 9, bottom: you.y + 9 }] : [],
  );

  // Faces stand closer than a finger is wide, and their 40 px tap boxes overlap: the nearest face is
  // the one meant. A press from the keyboard has no place, and is the button's own.
  const meant = (event: MouseEvent, own: StationRow): StationRow => {
    const on = root.current?.getBoundingClientRect();
    if (!on?.width || event.detail === 0) return own;
    const x = ((event.clientX - on.left) / on.width) * wide;
    const y = ((event.clientY - on.top) / on.height) * height;
    const far = ({ at }: (typeof placed)[number]) => Math.hypot(at.x - x, at.y - y);
    return placed.reduce((a, b) => (far(b) < far(a) ? b : a)).st;
  };

  const live = Boolean(focus) && !tuning;
  const from = city
    ? { left: percent(city.x, wide), top: percent(city.y, height) }
    : { left: '50%', top: '55%' };
  const bow =
    spot && you
      ? `M${spot.x} ${spot.y}Q${(spot.x + you.x) / 2} ${Math.min(spot.y, you.y) - Math.abs(spot.x - you.x) * 0.22 - 8} ${you.x} ${you.y}`
      : '';

  return (
    <div
      ref={stage}
      className="saver-stage"
      data-cover={turns.up ? 'up' : undefined}
      inert={turns.up}
      style={
        {
          '--saver-ratio': 1 / STAGE_SHAPE,
          aspectRatio: wide / height,
          ...skyStyle(sky),
        } as CSSProperties
      }
    >
      <Sun of={focus?.slot ?? null} at={from} tint={tint} still={still} />
      {weather}
      <svg
        className="saver-drawing"
        viewBox={`0 0 ${wide} ${height}`}
        role="img"
        aria-label="Map of the United States with a face at every station's city"
      >
        <Land land={land} thick={face * 0.17}>
          {stations.map((st) => {
            const at = cities.get(String(st.slot));
            const { km } = airOf(st.name);
            return at && km ? (
              // How far its FM signal really reaches.
              <ellipse
                key={st.slot}
                className="saver-reach"
                style={stationStyle(st.look)}
                cx={at.x}
                cy={at.y}
                rx={km * KM * land.kx}
                ry={km * KM * land.ky}
              />
            ) : null;
          })}
          {city && live && !still ? (
            <g
              className="saver-rings"
              data-rings={focus?.slot}
              style={stationStyle(focus?.look ?? null)}
            >
              {[0, 1, 2].map((ring) => (
                <ellipse
                  key={ring}
                  cx={city.x}
                  cy={city.y}
                  rx={wide * 0.3}
                  ry={wide * 0.21}
                  strokeWidth={Math.max(3, face * 0.08)}
                />
              ))}
            </g>
          ) : null}
        </Land>
        {[...masts]
          .sort((a, b) => a.foot.y - b.foot.y)
          .map((mast) => {
            const id = mast.faces[0]?.id ?? '';
            const st = named.get(id);
            return (
              <g key={id} data-tower={mast.pin ? 'pin' : mast.kind}>
                <Tower mast={mast} air={airOf(st?.name ?? '')} face={face} />
                {mast.pin ? (
                  <circle
                    className="saver-pin"
                    style={stationStyle(st?.look ?? null)}
                    cx={mast.foot.x}
                    cy={mast.foot.y}
                    r={Math.max(3.2, face * 0.1)}
                  />
                ) : null}
              </g>
            );
          })}
        {bow && focus ? (
          <g
            key={focus.slot}
            className="saver-route"
            style={stationStyle(focus.look)}
            data-state={tuning ? 'tuning' : 'playing'}
            data-to={focus.slot}
          >
            <path className="saver-route-casing" pathLength={100} d={bow} />
            <path className="saver-route-signal" d={bow} />
          </g>
        ) : null}
      </svg>
      {you ? (
        <You
          you={you}
          city={listener?.city}
          wide={wide}
          height={height}
          live={live ? focus : null}
        />
      ) : null}

      {placed.map(({ st, at }) => {
        const state = st.slot !== focus?.slot ? 'idle' : tuning ? 'tuning' : 'playing';
        return (
          <button
            key={st.slot}
            type="button"
            className="saver-spot"
            style={
              {
                ...stationStyle(st.look),
                left: percent(at.x, wide),
                top: percent(at.y, height),
                // 0 in the east, where night and day both come from, to 1 in the west
                '--saver-west': Math.round(100 - (100 * at.x) / wide) / 100,
              } as CSSProperties
            }
            data-face={st.slot}
            data-state={state}
            aria-label={tuneName(st)}
            aria-pressed={sounds(st)}
            aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
            onClick={(event) => onTune(meant(event, st))}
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
                  left: percent(spot.x, wide),
                  top: percent(spot.y, height),
                  // Always towards the middle of the map, so it never leaves the window.
                  '--saver-way': spot.x > wide / 2 ? -1 : 1,
                  // As its face has it: after a cover they come when the face is back.
                  '--saver-west': Math.round(100 - (100 * spot.x) / wide) / 100,
                } as CSSProperties
              }
            >
              {note}
            </span>
          ))
        : null}

      <Sleeves {...turns} sky={sky} />
    </div>
  );
}
