// The heads of #195 ("B, its town"), and the radio creature a station gets until somebody
// draws its thing. Each is drawn in a 100 by 100 box, `fill` being the station's own gradient.
import type { ReactNode } from 'react';
import type { StationRow } from '../../../api';
import {
  Dot,
  type EyeKind,
  Eyes,
  INK,
  Mouth,
  type MouthKind,
  outlined,
  Stroke,
  WHITE,
} from './parts';

export interface HeadProps {
  fill: string;
  hue: number;
  singing: boolean;
}

/**
 * Where a Santa hat sits on a head: the middle of its brim and its width, in the box's own units,
 * and how far it turns besides the station's lean. Above the eyes, always.
 */
export interface HatPlace {
  x: number;
  y: number;
  width: number;
  tilt?: number;
}

export interface Head {
  id: string;
  /** How it moves while it sings; null stands still (it talks). */
  dance: 'breathe' | 'beat' | 'swing' | 'swell' | 'shimmer' | null;
  hat: HatPlace;
  draw: (props: HeadProps) => ReactNode;
}

const COFFEE = 'oklch(0.42 0.07 50)';
const pale = (hue: number) => `oklch(0.95 0.05 ${hue})`;
const deep = (hue: number) => `oklch(0.62 0.15 ${hue})`;

const r1 = (v: number) => Math.round(v * 10) / 10;

const eyesAndMouth = (
  eyes: [EyeKind, number, number, number, number?],
  mouth: [MouthKind, number, number, number],
  singing: boolean,
) => (
  <>
    <Eyes kind={eyes[0]} x={eyes[1]} y={eyes[2]} gap={eyes[3]} size={eyes[4]} />
    <Mouth kind={mouth[0]} x={mouth[1]} y={mouth[2]} size={mouth[3]} singing={singing} />
  </>
);

/** By the call sign or name in the station's own name, never its slot: the lineup changes (#257). */
export const HEADS: { station: RegExp; head: Head }[] = [
  {
    station: /\bKUTX\b/,
    head: {
      id: 'bat',
      dance: 'breathe',
      hat: { x: 50, y: 28, width: 62 },
      draw: ({ fill, singing }) => (
        <>
          <g className="face-wing-left">
            {outlined(
              'M30 44C18 26 4 24 -14 30C-8 40 -10 50 -14 62C-4 56 4 58 8 68C14 60 22 60 28 70Z',
              fill,
            )}
          </g>
          <g className="face-wing-right">
            {outlined(
              'M70 44C82 26 96 24 114 30C108 40 110 50 114 62C104 56 96 58 92 68C86 60 78 60 72 70Z',
              fill,
            )}
          </g>
          {outlined(
            'M24 14L40 27Q50 24 60 27L76 14L79 42C86 66 74 90 50 90C26 90 14 66 21 42Z',
            fill,
          )}
          {eyesAndMouth(['dot', 50, 49, 13, 1.05], ['smile', 50, 69, 0.95], singing)}
        </>
      ),
    },
  },
  {
    station: /\bKEXP\b/,
    head: {
      id: 'coffee',
      dance: 'beat',
      hat: { x: 45, y: 24, width: 80 },
      draw: ({ fill, singing }) => (
        <>
          {singing ? (
            <g className="face-steam">
              <Stroke d="M34 12q-7 -7 0 -14t0 -14M54 12q-7 -7 0 -14t0 -14" />
            </g>
          ) : null}
          {outlined('M74 36H86C102 36 102 70 82 70H72V58H80C88 58 88 48 82 48H74Z', fill)}
          {outlined('M12 22H78V74Q78 90 60 90H30Q12 90 12 74Z', fill)}
          <path d="M17 27H73V34H17Z" fill={COFFEE} />
          {eyesAndMouth(['tall', 45, 52, 14, 0.95], ['o', 45, 74, 0.85], singing)}
        </>
      ),
    },
  },
  {
    station: /\bThe Current\b/,
    head: {
      id: 'mitten',
      dance: 'breathe',
      hat: { x: 42, y: 19, width: 64 },
      draw: ({ fill, singing }) => (
        <>
          {outlined(
            'M18 68V38C18 8 66 8 66 38V44C70 32 84 26 92 34C99 42 86 58 72 70V72H18Z',
            fill,
          )}
          {outlined('M14 68H76V90H14Z', WHITE)}
          <Stroke d="M29 75V83M45 75V83M61 75V83" width={5} />
          {eyesAndMouth(['dot', 42, 38, 11.5, 0.95], ['smile', 42, 54, 0.75], singing)}
        </>
      ),
    },
  },
  {
    station: /\bWXPN\b/,
    head: {
      id: 'bell',
      dance: 'breathe',
      hat: { x: 50, y: 18, width: 62 },
      draw: ({ fill, hue, singing }) => (
        <>
          <ellipse
            className="face-line face-clapper"
            cx="50"
            cy="90"
            rx="9"
            ry="8"
            fill={deep(hue)}
          />
          {outlined('M42 16V8H58V16', fill)}
          {outlined(
            'M50 13C74 13 76 32 78 52C79 68 86 74 94 86H6C14 74 21 68 22 52C24 32 26 13 50 13Z',
            fill,
          )}
          <Stroke d="M74 86L69 76L73 69L69 62" width={4} />
          {eyesAndMouth(['dot', 50, 42, 13], ['smile', 50, 62, 0.9], singing)}
        </>
      ),
    },
  },
  {
    station: /\bWYEP\b/,
    head: {
      id: 'nut',
      dance: 'beat',
      hat: { x: 50, y: 13, width: 70 },
      draw: ({ fill, hue, singing }) => (
        <>
          {outlined('M27 10H73L97 51L73 92H27L3 51Z', fill)}
          <Eyes kind="tall" x={50} y={38} gap={18} size={0.95} />
          <circle className="face-line" cx="50" cy="67" r={singing ? 17 : 13} fill={pale(hue)} />
          {singing ? (
            <circle
              className="face-mouth"
              style={{ transformOrigin: '50px 67px' }}
              cx="50"
              cy="67"
              r="13"
              fill={INK}
            />
          ) : (
            <Dot x={50} y={67} rx={6} />
          )}
        </>
      ),
    },
  },
  {
    station: /\bWWOZ\b/,
    head: {
      id: 'moon',
      dance: 'swing',
      hat: { x: 36, y: 10, width: 62, tilt: -8 },
      draw: ({ fill, singing }) => (
        <>
          {outlined(
            'M80 6C36 -8 -4 18 -2 54C0 92 46 110 92 84C72 82 65 68 66 48C67 30 72 16 80 6Z',
            fill,
          )}
          {eyesAndMouth(['shut', 33, 42, 15, 0.95], ['horn', 33, 68, 0.85], singing)}
        </>
      ),
    },
  },
  {
    station: /\bWNCU\b/,
    head: {
      id: 'bull',
      dance: 'swing',
      hat: { x: 50, y: 19, width: 60 },
      draw: ({ fill, hue, singing }) => (
        <>
          {outlined('M26 34C6 34 -4 20 -2 2C10 16 22 18 36 20Z', WHITE)}
          {outlined('M74 34C94 34 104 20 102 2C90 16 78 18 64 20Z', WHITE)}
          {outlined(
            'M50 14C74 14 82 30 78 50C76 60 78 66 78 72C78 88 64 94 50 94C36 94 22 88 22 72C22 66 24 60 22 50C18 30 26 14 50 14Z',
            fill,
          )}
          <ellipse className="face-line" cx="50" cy="75" rx="24" ry="17" fill={pale(hue)} />
          <Eyes kind="dot" x={50} y={44} gap={14} size={1.05} />
          {singing ? (
            <>
              <Mouth kind="o" x={50} y={80} size={0.75} singing />
              <Dot x={40} y={68} rx={3} />
              <Dot x={60} y={68} rx={3} />
            </>
          ) : (
            <>
              <Dot x={41} y={71} rx={4} />
              <Dot x={59} y={71} rx={4} />
              <Stroke d="M43 80Q50 92 57 80" width={5} />
            </>
          )}
        </>
      ),
    },
  },
  {
    station: /\bWUNC\b/,
    head: {
      id: 'bubble',
      dance: null,
      hat: { x: 32, y: 15, width: 60, tilt: -12 },
      draw: ({ fill, singing }) => (
        <>
          {outlined(
            'M22 12H78Q94 12 94 28V60Q94 76 78 76H48L26 95V76H22Q6 76 6 60V28Q6 12 22 12Z',
            fill,
          )}
          {eyesAndMouth(['level', 50, 38, 17], ['flat', 50, 60, 1], singing)}
        </>
      ),
    },
  },
  {
    station: /\bDave FM\b/,
    head: {
      id: 'mountain',
      dance: 'beat',
      hat: { x: 48, y: 18, width: 58 },
      draw: ({ fill, singing }) => (
        <>
          {outlined('M2 90L40 16Q48 4 56 16L68 38L74 32Q80 28 84 36L104 90Z', fill)}
          {outlined('M27 41L40 16Q48 4 56 16L69 40L59 34L49 44L39 33Z', WHITE)}
          {eyesAndMouth(['dot', 49, 57, 14], ['tongue', 49, 74, 0.85], singing)}
        </>
      ),
    },
  },
];

// ---- a station nobody has drawn ----------------------------------------------------------------

const EYES: Record<string, EyeKind> = {
  breathe: 'dot',
  beat: 'tall',
  swing: 'lid',
  swell: 'shut',
  shimmer: 'happy',
  steady: 'level',
};
const VOICES: MouthKind[] = ['o', 'smile', 'smirk', 'teeth'];

/** The lumpy outline, from the station's place on the dial and on the map. */
function blob(frequency: number, lat: number, lon: number): string {
  const lumps = 3 + (Math.round(frequency * 10) % 5);
  const turn = (((-lon * 7) % 360) * Math.PI) / 180;
  const deepness = 0.05 + ((Math.abs(lat) % 5) / 5) * 0.05;
  const points = Array.from({ length: 48 }, (_, i) => {
    const t = (i * Math.PI) / 24;
    const r = 41 * (1 + deepness * Math.cos(lumps * t + turn));
    return `${r1(50 + r * Math.cos(t))} ${r1(54 + r * Math.sin(t))}`;
  });
  return `M${points.join('L')}Z`;
}

/** The radio creature with an aerial: a different one for every station, by the same rule. */
export function creature({ name, look }: Pick<StationRow, 'name' | 'look'>): Head {
  // a station with no frequency is told apart by its name
  const f =
    look?.frequency ?? 87.5 + ([...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 205) / 10;
  const kind = look?.pulse.kind ?? 'breathe';
  const eyes = EYES[kind] ?? 'dot';
  const mouth: MouthKind =
    kind === 'steady'
      ? 'flat'
      : kind === 'swell'
        ? 'aria'
        : (VOICES[Math.round((look?.pulse.period ?? 2) * 10) % VOICES.length] as MouthKind);
  const gap = 14 + (Math.max(0, Math.min(20.5, f - 87.5)) / 20.5) * 10;
  const outline = blob(f, look?.lat ?? 40, look?.lon ?? -95);
  return {
    id: 'creature',
    dance: kind === 'steady' ? null : kind in EYES ? (kind as Head['dance']) : 'breathe',
    // beside the aerial, not on it
    hat: { x: 32, y: 21, width: 60, tilt: -16 },
    draw: ({ fill, singing }) => (
      <>
        {outlined('M50 18V-6', 'none')}
        <circle className="face-line" cx="50" cy="-8" r="7" fill={WHITE} />
        {outlined(outline, fill)}
        {eyesAndMouth([eyes, 50, 46, gap], [mouth, 50, 70, 1], singing)}
      </>
    ),
  };
}

export function headFor(station: Pick<StationRow, 'name' | 'look'>): Head {
  return HEADS.find((h) => h.station.test(station.name))?.head ?? creature(station);
}
