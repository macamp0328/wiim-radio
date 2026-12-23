/**
 * The Santa hat (#279): on a station's chip on the map and on its face on the screensaver, while its
 * key wears the tree (`wearsTree`). A picture only: the spoken names say it.
 *
 * Which hat a station gets is a fixed rule from its slot number, so it never changes while being
 * looked at. Seven shapes and the two sides give 14 different hats for any 14 slots in a row; the
 * band and the tilt vary further. Where it sits is the caller's: the middle of the brim, how wide
 * the drawing is, and how far it leans, so that another head shape (#195) can wear the same hats.
 */
import type { CSSProperties, ReactNode } from 'react';
import './SantaHat.css';

const RED = '#d4182f';
const FUR = '#fffdf6';
const LEAF = '#2f8f4e';

/** The drawing is 40 by 32, and the brim's middle is here. */
export const HAT_BOX = { width: 40, height: 32, brimX: 20, brimY: 27 };

const ink = { stroke: 'var(--ink)', strokeLinejoin: 'round' as const, strokeWidth: 2 };

/** A bobble, and the point it swings from. */
function Bobble({ x, y, r, at }: { x: number; y: number; r: number; at: [number, number] }) {
  return (
    <g className="santa-bobble" style={{ transformOrigin: `${at[0]}px ${at[1]}px` }}>
      <circle cx={x} cy={y} r={r} fill={FUR} {...ink} />
    </g>
  );
}

/**
 * The shapes, each drawn leaning to the right. `brim` is the width of the fur band under it, in the
 * drawing's units.
 */
const SHAPES: { name: string; brim: number; draw: () => ReactNode }[] = [
  {
    name: 'floppy',
    brim: 28,
    draw: () => (
      <>
        <path
          d="M8 27C9 15 15 7 23 7C30 7 35 13 36 21L31 22C29 17 27 16 26 16L32 27Z"
          fill={RED}
          {...ink}
        />
        <Bobble x={34} y={23} r={4.5} at={[33, 19]} />
      </>
    ),
  },
  {
    name: 'tall',
    brim: 24,
    draw: () => (
      <>
        <path d="M10 27Q17 14 23 4Q25 15 30 27Z" fill={RED} {...ink} />
        <Bobble x={23.5} y={5} r={4} at={[23, 9]} />
      </>
    ),
  },
  {
    name: 'tiny',
    brim: 22,
    draw: () => (
      <>
        <path d="M12 27Q14 17 20 12Q26 17 28 27Z" fill={RED} {...ink} />
        <Bobble x={20} y={10} r={4.5} at={[20, 14]} />
      </>
    ),
  },
  {
    name: 'pompom',
    brim: 28,
    draw: () => (
      <>
        <path d="M8 27C8 17 13 12 20 12C27 12 32 17 32 27Z" fill={RED} {...ink} />
        <Bobble x={24} y={10} r={6.5} at={[22, 14]} />
      </>
    ),
  },
  {
    name: 'striped',
    brim: 26,
    draw: () => (
      <>
        <path d="M9 27Q14 10 27 7Q33 8 35 14L29 16Q28 14 26 15L31 27Z" fill={RED} {...ink} />
        <path
          d="M13 19.5Q19 17 29 21M18 12.5Q22 11.5 27 13.5"
          fill="none"
          stroke={FUR}
          strokeWidth="3.4"
        />
        <Bobble x={33} y={16} r={4} at={[31, 12]} />
      </>
    ),
  },
  {
    name: 'bent',
    brim: 26,
    draw: () => (
      <>
        <path d="M9 27L17 8L34 9L33 15L24 15L31 27Z" fill={RED} {...ink} />
        <path d="M17 8L24 15" fill="none" {...ink} />
        <Bobble x={34} y={13} r={4} at={[33, 9]} />
      </>
    ),
  },
  {
    name: 'curly',
    brim: 24,
    draw: () => (
      <>
        <path
          d="M10 27C11 15 16 6 24 4C32 3 37 8 35 14C34 18 28 17 28 13C28 11 30 10 31 11C26 9 23 14 30 27Z"
          fill={RED}
          {...ink}
        />
        <Bobble x={31} y={13} r={3.2} at={[30, 10]} />
      </>
    ),
  },
];

/** The band under it: a smooth roll, a fluffy one, or one with a sprig of holly. */
const BANDS = ['smooth', 'fluffy', 'holly'] as const;

function Band({ kind, width }: { kind: (typeof BANDS)[number]; width: number }) {
  const left = HAT_BOX.brimX - width / 2;
  const roll = <rect x={left} y={23.5} width={width} height={7} rx={3.5} fill={FUR} {...ink} />;
  if (kind === 'fluffy') {
    const lumps = Math.round(width / 6);
    const step = (width - 4) / lumps;
    let d = `M${left + 2} 24`;
    for (let i = 0; i < lumps; i++) d += `q${step / 2} -3.5 ${step} 0`;
    d += 'a3 3.2 0 0 1 0 6.4';
    for (let i = 0; i < lumps; i++) d += `q${-step / 2} 3 ${-step} 0`;
    d += 'a3 3.2 0 0 1 0 -6.4Z';
    return <path d={d} fill={FUR} {...ink} strokeWidth={1.8} />;
  }
  return (
    <>
      {roll}
      {kind === 'holly' ? (
        <g stroke="var(--ink)" strokeWidth="1">
          <path d="M15 27Q10 21 7 25Q11 30 15 27ZM15 27Q17 20 22 22Q21 28 15 27Z" fill={LEAF} />
          <circle cx="15" cy="27.5" r="2.4" fill={RED} />
        </g>
      ) : null}
    </>
  );
}

export interface HatLook {
  shape: number;
  /** 1 leans to the right, -1 to the left. */
  side: 1 | -1;
  band: (typeof BANDS)[number];
  /** How far it sits askew, in degrees. */
  lean: number;
}

const LEANS = [6, 14, 2, 18, 10];

/** The station's own hat: the same every time it is asked. */
export function hatLook(slot: number): HatLook {
  const n = Math.abs(Math.trunc(slot));
  const side = n % 2 ? 1 : -1;
  return {
    shape: n % SHAPES.length,
    side,
    band: BANDS[n % BANDS.length] as HatLook['band'],
    lean: side * (LEANS[n % LEANS.length] as number),
  };
}

export interface SantaHatProps {
  look: HatLook;
  /** The middle of the brim, in the parent box (a CSS length, a percentage will do). */
  x: string;
  y: string;
  /** How wide the whole drawing is. */
  width: string;
  /** Turned this much more than the station's own lean, in degrees. */
  tilt?: number;
  /** The bobble swings: only where something is live. */
  swing?: boolean;
}

export function SantaHat({ look, x, y, width, tilt = 0, swing = false }: SantaHatProps) {
  const shape = SHAPES[look.shape] as (typeof SHAPES)[number];
  return (
    <span
      className="santa-hat"
      aria-hidden="true"
      data-shape={shape.name}
      data-side={look.side}
      data-band={look.band}
      data-swing={swing ? 'true' : undefined}
      style={
        {
          left: x,
          top: y,
          width,
          rotate: `${look.lean + tilt}deg`,
        } as CSSProperties
      }
    >
      <svg viewBox={`0 0 ${HAT_BOX.width} ${HAT_BOX.height}`} aria-hidden="true" focusable="false">
        <g transform={look.side < 0 ? `translate(${HAT_BOX.width}) scale(-1 1)` : undefined}>
          {shape.draw()}
          <Band kind={look.band} width={shape.brim} />
        </g>
      </svg>
    </span>
  );
}
