// The heads of #195 ("B, its town"), and the radio creature a station gets until somebody draws its
// thing. A station that leaves the lineup keeps its head here (SHELF in onair/stations.py): it may
// come back. Each is drawn in a 100 by 100 box, `fill` being the station's own gradient.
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

const LEAF = 'oklch(0.62 0.15 145)';
const COFFEE = 'oklch(0.42 0.07 50)';
const WAFFLE = 'oklch(0.8 0.1 75)';
const OAK = 'oklch(0.66 0.08 60)';
const BEAK = 'oklch(0.82 0.15 75)';
const pale = (hue: number) => `oklch(0.95 0.05 ${hue})`;
const deep = (hue: number) => `oklch(0.62 0.15 ${hue})`;

const r1 = (v: number) => Math.round(v * 10) / 10;

const SUN_RAYS = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5;
  const at = (turn: number, far: number) =>
    `${r1(50 + far * Math.cos(turn))} ${r1(50 + far * Math.sin(turn))}`;
  return `M${at(a - 0.22, 30)}L${at(a, 52)}L${at(a + 0.22, 30)}Z`;
}).join('');

const PETALS = [0, 1, 2, 3, 4].map((i) => {
  const a = -Math.PI / 2 + i * Math.PI * 0.4;
  return { x: r1(50 + 27 * Math.cos(a)), y: r1(52 + 27 * Math.sin(a)), a };
});

/** The six-pointed star of Chicago's flag, its points sharp as they are there. */
const STAR = `M${Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6 - Math.PI / 2;
  const far = i % 2 ? 29 : 62;
  return `${r1(50 + far * Math.cos(a))} ${r1(52 + far * Math.sin(a))}`;
}).join('L')}Z`;

const BEAR = {
  pale: 'oklch(0.86 0.08 245)',
  light: 'oklch(0.74 0.13 247)',
  mid: 'oklch(0.65 0.16 250)',
  deep: 'oklch(0.55 0.17 254)',
};
const BEAR_HEAD = 'M30 6H70L92 28L98 54L82 80L64 98H36L18 80L2 54L8 28Z';
/** The flat faces the bear is built of, lit from the upper left. */
const BEAR_FACETS: [string, keyof typeof BEAR][] = [
  ['M30 6H70L50 32Z', 'light'],
  ['M70 6L92 28L50 32Z', 'deep'],
  ['M8 28L50 32L2 54Z', 'light'],
  ['M92 28L98 54L50 32Z', 'mid'],
  ['M2 54L30 60L18 80Z', 'deep'],
  ['M98 54L70 60L82 80Z', 'deep'],
  ['M50 32L38 58H62Z', 'light'],
  ['M38 58L26 72L36 98H64L74 72L62 58Z', 'pale'],
];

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
    // the FM station is another one, which nobody has drawn
    station: /\bKCRW\b(?! FM)/,
    head: {
      id: 'sun',
      dance: 'shimmer',
      hat: { x: 50, y: 21, width: 70 },
      draw: ({ fill, singing }) => (
        <>
          <g className="face-rays">{outlined(SUN_RAYS, fill)}</g>
          <circle className="face-line" cx="50" cy="50" r="33" fill={fill} />
          {eyesAndMouth(['shut', 50, 43, 14, 0.95], ['smile', 50, 60, 0.9], singing)}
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
    station: /\bWFUV\b/,
    head: {
      id: 'apple',
      dance: 'shimmer',
      hat: { x: 36, y: 30, width: 62, tilt: -10 },
      draw: ({ fill, singing }) => (
        <>
          {outlined('M50 26C50 14 54 8 60 4', 'none')}
          {outlined('M55 17C62 2 80 2 88 8C82 22 66 26 55 17Z', LEAF)}
          {outlined(
            'M50 28C62 18 92 20 92 50C92 76 74 94 60 92Q50 88 40 92C26 94 8 76 8 50C8 20 38 18 50 28Z',
            fill,
          )}
          {eyesAndMouth(['happy', 50, 48, 17], ['smile', 50, 68, 0.9], singing)}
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
    station: /\bWBGO\b/,
    head: {
      id: 'blossom',
      dance: 'swing',
      hat: { x: 50, y: 17, width: 64 },
      draw: ({ fill, singing }) => (
        <>
          {PETALS.map((p) => (
            <circle key={p.a} className="face-line" cx={p.x} cy={p.y} r="22" fill={fill} />
          ))}
          {PETALS.map((p) => (
            <circle key={p.a} cx={p.x} cy={p.y} r="20.5" fill={fill} />
          ))}
          <circle cx="50" cy="52" r="16" fill={fill} />
          {PETALS.map((p) => (
            <Stroke
              key={p.a}
              width={4}
              d={`M${r1(p.x + 21 * Math.cos(p.a))} ${r1(p.y + 21 * Math.sin(p.a))}L${r1(p.x + 13 * Math.cos(p.a))} ${r1(p.y + 13 * Math.sin(p.a))}`}
            />
          ))}
          {eyesAndMouth(['lid', 50, 46, 15], ['smirk', 50, 65, 0.9], singing)}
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
    station: /\bWQXR\b/,
    head: {
      id: 'skyscraper',
      dance: 'swell',
      hat: { x: 50, y: 15, width: 56 },
      draw: ({ fill, singing }) => (
        <>
          {outlined('M50 -14V8', 'none')}
          {outlined('M36 26V12Q50 -2 64 12V26H76V50H86V94H14V50H24V26Z', fill)}
          {eyesAndMouth(['shut', 50, 41, 11, 0.8], ['aria', 50, 66, 1], singing)}
          <Stroke d="M25 64V70M25 80V86M75 64V70M75 80V86" width={5} />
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
  {
    // Chilltown, a name Jersey City goes by
    station: /\bWFMU\b/,
    head: {
      id: 'ice',
      dance: 'shimmer',
      hat: { x: 48, y: 17, width: 62, tilt: -6 },
      draw: ({ fill, hue, singing }) => (
        <>
          {outlined(
            'M2 92C2 84 20 86 34 86H74C90 82 106 86 104 93C102 101 82 97 70 101C54 106 46 98 30 100C12 102 2 99 2 92Z',
            pale(hue),
          )}
          {outlined('M10 28L28 9H92L74 28Z', pale(hue))}
          {outlined('M74 28L92 9V72L74 92Z', deep(hue))}
          {outlined('M10 28H74V84Q74 92 66 92H18Q10 92 10 84Z', fill)}
          <path
            d="M17 47V37Q17 35 19 35H29"
            fill="none"
            stroke={WHITE}
            strokeWidth={5}
            strokeLinecap="round"
          />
          {singing ? (
            <path
              className="face-line face-drip"
              d="M87 76q7 10 0 13q-7 -3 0 -13Z"
              fill={pale(hue)}
            />
          ) : null}
          {eyesAndMouth(['happy', 42, 52, 14, 0.95], ['o', 42, 73, 0.95], singing)}
        </>
      ),
    },
  },
  {
    // a star off Chicago's flag
    station: /\bWFMT\b/,
    head: {
      id: 'star',
      dance: 'swell',
      hat: { x: 50, y: 20, width: 42 },
      draw: ({ fill, singing }) => (
        <>
          {outlined(STAR, fill)}
          {eyesAndMouth(['lid', 50, 45, 11.5, 0.75], ['aria', 50, 63, 0.9], singing)}
        </>
      ),
    },
  },
  {
    // WXYC sent its programme over the internet on 7 November 1994, ahead of nearly everyone
    station: /\bWXYC\b/,
    head: {
      id: 'computer',
      dance: 'shimmer',
      hat: { x: 30, y: 9, width: 58, tilt: -12 },
      draw: ({ fill, hue, singing }) => (
        <>
          {outlined('M36 74H64L68 86H32Z', fill)}
          {outlined('M16 84H84Q90 84 90 90V98H10V90Q10 84 16 84Z', fill)}
          {outlined('M12 4H88Q98 4 98 14V66Q98 76 88 76H12Q2 76 2 66V14Q2 4 12 4Z', fill)}
          {outlined(
            'M20 13H80Q88 13 88 21V55Q88 63 80 63H20Q12 63 12 55V21Q12 13 20 13Z',
            pale(hue),
          )}
          <Dot x={84} y={70} rx={3} />
          {eyesAndMouth(['tall', 50, 30, 16, 0.8], ['smile', 50, 48, 0.85], singing)}
        </>
      ),
    },
  },
  {
    // "Bird Flight", WKCR's long-running Charlie Parker programme
    station: /\bWKCR\b/,
    head: {
      id: 'bird',
      dance: 'swing',
      hat: { x: 42, y: 13, width: 56, tilt: -6 },
      draw: ({ fill, hue, singing }) => (
        <>
          <Stroke d="M40 86V101M32 102H46M62 86V101M54 102H68" width={5} />
          {outlined('M62 40L112 10L104 32L116 34L98 52L106 58L76 72Z', deep(hue))}
          {outlined(
            'M44 6C70 6 84 28 84 52C84 78 68 92 48 92C24 92 8 76 8 48C8 22 22 6 44 6Z',
            fill,
          )}
          {outlined('M58 58C70 52 82 56 88 64C76 82 60 80 52 70', deep(hue))}
          {singing ? (
            <>
              {outlined('M28 44L-10 46L26 61Z', BEAK)}
              {outlined('M26 61L-3 80L34 74Z', BEAK)}
            </>
          ) : (
            outlined('M28 48L-8 62L30 68Z', BEAK)
          )}
          <Eyes kind="dot" x={42} y={34} gap={14} size={1.05} />
        </>
      ),
    },
  },
  {
    // films: the city's trade, and a school of its own at KXLU's university
    station: /\bKXLU\b/,
    head: {
      id: 'clapper',
      dance: 'beat',
      hat: { x: 24, y: 23, width: 50, tilt: -20 },
      draw: ({ fill, singing }) => (
        <>
          <g className="face-clapstick">
            {outlined('M6 22H96V38H6Z', WHITE)}
            <path d="M18 22H34L24 38H8ZM48 22H64L54 38H38ZM78 22H94L84 38H68Z" fill={INK} />
          </g>
          {outlined('M6 40H96V88Q96 94 88 94H14Q6 94 6 88Z', fill)}
          {outlined('M6 40H96V52H6Z', WHITE)}
          <path d="M22 40H38L48 52H32ZM54 40H70L80 52H64ZM86 40H96V52Z" fill={INK} />
          {eyesAndMouth(['dot', 50, 64, 16], ['teeth', 50, 81, 0.75], singing)}
        </>
      ),
    },
  },
  {
    // Milwaukee calls itself the frozen custard capital of the world
    station: /\bWMSE\b/,
    head: {
      id: 'custard',
      dance: 'beat',
      hat: { x: 36, y: 15, width: 54, tilt: -14 },
      draw: ({ fill, singing }) => (
        <>
          {outlined('M20 62L50 108L80 62Z', WAFFLE)}
          <Stroke d="M31 79L59 94M41 94L69 79M33 68L68 86M32 86L67 68" width={2.5} />
          {outlined(
            'M54 -10C56 0 76 2 72 16C90 18 92 34 84 40C100 46 98 68 80 68Q70 74 60 68Q50 74 40 68Q30 74 20 68C2 68 0 46 16 40C8 32 12 18 30 16C32 6 50 8 54 -10Z',
            fill,
          )}
          <Stroke d="M32 17Q52 24 72 16" width={3} />
          {eyesAndMouth(['dot', 50, 36, 15], ['tongue', 50, 54, 0.85], singing)}
        </>
      ),
    },
  },
  {
    // Berkeley's coast live oaks, which the city protects by law
    station: /\bKALX\b/,
    head: {
      id: 'acorn',
      dance: 'breathe',
      hat: { x: 36, y: 20, width: 62, tilt: -12 },
      draw: ({ fill, singing }) => (
        <>
          {outlined('M14 44H86C90 72 70 90 56 96L50 106L44 96C30 90 10 72 14 44Z', fill)}
          {outlined('M46 14Q46 2 58 -6L65 0Q56 5 56 14Z', OAK)}
          {outlined('M6 40C6 20 26 11 50 11C74 11 94 20 94 40Q94 48 86 48H14Q6 48 6 40Z', OAK)}
          <Stroke
            d="M18 40L38 18M36 44L62 16M58 44L80 24M18 26L38 44M36 16L62 44M60 16L82 40"
            width={2.5}
          />
          {eyesAndMouth(['shut', 50, 62, 15, 0.95], ['smile', 50, 77, 0.8], singing)}
        </>
      ),
    },
  },
  {
    // Music City
    station: /\bWNXP\b/,
    head: {
      id: 'guitar',
      dance: 'breathe',
      hat: { x: 47, y: 27, width: 48, tilt: -14 },
      draw: ({ fill, hue, singing }) => (
        <>
          {outlined('M42 30V-12H58V30Z', OAK)}
          <Stroke d="M42 -2H58M42 8H58M42 18H58" width={2.5} />
          {outlined('M39 -12L35 -28H65L61 -12Z', fill)}
          <Stroke d="M27 -24H35M29 -16H37M65 -24H73M63 -16H71" width={4.5} />
          {outlined(
            'M50 23C68 23 78 31 77 43C76 50 68 53 70 59C72 63 96 64 96 82C96 100 76 108 50 108C24 108 4 100 4 82C4 64 28 63 30 59C32 53 24 50 23 43C22 31 32 23 50 23Z',
            fill,
          )}
          <circle className="face-line" cx="50" cy="78" r="17" fill={pale(hue)} />
          <path d="M34 98H66V103H34Z" fill={INK} />
          {eyesAndMouth(['happy', 50, 43, 12.5, 0.9], ['smile', 50, 77, 0.8], singing)}
        </>
      ),
    },
  },
  {
    // Denver's big blue bear, "I See What You Mean" by Lawrence Argent (2005): faceted, its paws up on
    // the convention center's glass as it looks in. Blue whatever the station's colour.
    station: /\bThe Drop\b/,
    head: {
      id: 'bear',
      dance: 'beat',
      hat: { x: 50, y: 14, width: 58 },
      draw: ({ singing }) => (
        <>
          {outlined('M8 34L4 10L18 -4L36 8Z', BEAR.deep)}
          {outlined('M92 34L96 10L82 -4L64 8Z', BEAR.deep)}
          {outlined(BEAR_HEAD, BEAR.mid)}
          {BEAR_FACETS.map(([d, tone]) => (
            <path key={d} d={d} fill={BEAR[tone]} />
          ))}
          <path d={BEAR_HEAD} className="face-line" fill="none" />
          {eyesAndMouth(['dot', 50, 45, 20, 1.05], ['smile', 50, 82, 0.75], singing)}
          <path d="M38 58H62L56 68L50 71L44 68Z" fill={INK} />
          {(['left', 'right'] as const).map((side) => (
            <g key={side} transform={side === 'right' ? 'translate(100 0) scale(-1 1)' : undefined}>
              <g className={`face-paw face-paw-${side}`}>
                {outlined('M-10 78L-4 64L10 60L22 68L24 86L14 100L-4 98Z', BEAR.mid)}
                <path d="M-1 85L7 79L16 85L13 94H1Z" fill={BEAR.pale} />
                <Dot x={-2} y={76} rx={3.2} fill={BEAR.pale} />
                <Dot x={7} y={71} rx={3.2} fill={BEAR.pale} />
                <Dot x={16} y={76} rx={3.2} fill={BEAR.pale} />
              </g>
            </g>
          ))}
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
