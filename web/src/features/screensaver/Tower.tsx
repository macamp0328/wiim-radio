// What a station's face stands on (#434): the kind of thing it really broadcasts from (air.ts), drawn
// from its foot to its face. Sizes are in faces, so that a tower is the same on a phone and a TV.
import type { ReactNode } from 'react';
import type { Point } from '../map/geo';
import type { Air } from './air';
import type { Mast } from './towers';

export interface TowerProps {
  mast: Mast;
  air: Omit<Air, 'station'>;
  /** The size of a face on this stage. */
  face: number;
}

const INK = 'var(--ink)';
const CREAM = 'var(--key-cream)';
const HILL = 'color-mix(in srgb, var(--ink) 22%, var(--tray))';

/** A tower of crossed steel, `half` wide at the foot. */
function steel(foot: Point, top: Point, half: number, bay: number): string {
  const bays = Math.max(2, Math.round(Math.hypot(top.x - foot.x, top.y - foot.y) / bay));
  const at = (up: number, side: number) =>
    `${foot.x + (top.x - foot.x) * up + side * half * (1 - up)} ${foot.y + (top.y - foot.y) * up}`;
  let d = `M${at(0, -1)}L${at(1, 0)}L${at(0, 1)}`;
  for (let i = 0; i < bays; i++) {
    const a = i / bays;
    const b = (i + 1) / bays;
    d += `M${at(a, -1)}L${at(b, 1)}M${at(a, 1)}L${at(b, -1)}`;
  }
  return d;
}

/** Rows of windows, some of them lit. */
function windows(x: number, top: number, bottom: number, sides: number[], u: number, dark: string) {
  const rows = Math.max(1, Math.floor((bottom - top - 2 * u) / (6 * u)));
  return Array.from({ length: rows }, (_, row) =>
    sides.map((side, i) => (
      <rect
        // biome-ignore lint/suspicious/noArrayIndexKey: windows never move
        key={`${row} ${i}`}
        x={x + side - 1.4 * u}
        y={top + (3.4 + row * 6) * u}
        width={2.8 * u}
        height={2.9 * u}
        fill={(row + i) % 3 === 1 ? 'var(--led-amber)' : dark}
      />
    )),
  );
}

export function Tower({ mast: { foot, top, kind, pin, faces }, air, face }: TowerProps): ReactNode {
  const u = face / 40;
  const thin = Math.max(1.3, 1.6 * u);
  const line = { fill: 'none', stroke: INK, strokeWidth: thin, strokeLinecap: 'round' } as const;
  const solid = { stroke: INK, strokeWidth: thin * 1.25, strokeLinejoin: 'round' } as const;
  if (pin) return <path {...line} d={`M${foot.x} ${foot.y}L${top.x} ${top.y}`} />;

  const { x, y } = foot;
  const on = (up: number): Point => ({ x: x + (top.x - x) * up, y: y + (top.y - y) * up });
  // Faces that share a mast sit on its arm.
  const arm =
    faces.length > 1 ? (
      <path
        {...line}
        strokeWidth={thin * 2}
        d={`M${(faces[0]?.at.x ?? top.x) + face * 0.07} ${top.y + face * 0.25}L${top.x} ${top.y + face * 0.6}L${(faces.at(-1)?.at.x ?? top.x) - face * 0.07} ${top.y + face * 0.25}`}
      />
    ) : null;

  if (kind === 'wired') {
    // A slim banded mast, held up by wires.
    const bands = 7;
    return (
      <>
        {[0.45, 0.8].flatMap((up, i) =>
          [-1, 1].map((side) => {
            const p = on(up);
            return (
              <path
                key={`${up} ${side}`}
                {...line}
                strokeWidth={thin * 0.6}
                d={`M${p.x} ${p.y}L${x + side * face * (0.3 + i * 0.17)} ${y + face * 0.05}`}
              />
            );
          }),
        )}
        <path {...line} strokeWidth={4.4 * u + thin} d={`M${x} ${y}L${top.x} ${top.y}`} />
        {Array.from({ length: bands }, (_, i) => {
          const a = on((i + 0.25) / bands);
          const b = on((i + 0.72) / bands);
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: bands never move
              key={i}
              d={`M${a.x} ${a.y}L${b.x} ${b.y}`}
              stroke={CREAM}
              strokeWidth={3.3 * u}
            />
          );
        })}
        {arm}
      </>
    );
  }

  if (kind === 'skyscraper') {
    const w = face * 0.19;
    const high = y - top.y;
    const roof = y - high * Math.max(0.4, 1 - (face * 0.72) / high);
    const step = y - (y - roof) * 0.55;
    const mid = (step + roof) / 2;
    return (
      <>
        {air.box ? (
          <path
            {...line}
            strokeWidth={thin * 1.5}
            d={[-0.42, 0.42]
              .map((side) => `M${x + side * w} ${roof}L${top.x + side * w} ${top.y}`)
              .join('')}
          />
        ) : (
          <path {...line} strokeWidth={thin * 1.7} d={`M${x} ${roof}L${top.x} ${top.y}`} />
        )}
        <path
          {...solid}
          fill={air.box ? INK : CREAM}
          d={
            air.box
              ? `M${x - w} ${y}V${step}H${x - w * 0.62}V${roof}H${x + w * 0.62}V${step - face * 0.08}H${x + w}V${y}Z`
              : `M${x - w} ${y}V${step}H${x - w * 0.66}V${mid}H${x - w * 0.34}V${roof}H${x + w * 0.34}V${mid}H${x + w * 0.66}V${step}H${x + w}V${y}Z`
          }
        />
        {windows(x, step, y, [-0.45 * w, 0.45 * w], u, air.box ? CREAM : INK)}
        {arm}
      </>
    );
  }

  if (kind === 'hill' || kind === 'mountain') {
    const big = kind === 'mountain';
    const w = face * (big ? 0.46 : 0.36);
    const peak = y - face * (big ? 0.44 : 0.2);
    return (
      <>
        <path {...line} d={steel({ x, y: peak + 2 * u }, top, 3.4 * u, 9 * u)} />
        <path
          {...solid}
          fill={HILL}
          d={
            big
              ? `M${x - w} ${y}L${x - w * 0.3} ${peak + face * 0.12}L${x} ${peak}L${x + w * 0.45} ${y - face * 0.18}L${x + w} ${y}Z`
              : `M${x - w} ${y}Q${x - w * 0.5} ${peak} ${x} ${peak}T${x + w} ${y}Z`
          }
        />
        {big ? (
          <path
            fill="var(--well-white)"
            d={`M${x} ${peak + 1.5 * u}L${x - w * 0.24} ${peak + face * 0.15}L${x - w * 0.05} ${peak + face * 0.11}L${x + w * 0.1} ${peak + face * 0.18}L${x + w * 0.24} ${peak + face * 0.14}Z`}
          />
        ) : null}
        {arm}
      </>
    );
  }

  if (kind === 'roof') {
    const roof = y - face * (air.high ? 0.5 : 0.3);
    const w = face * (air.high ? 0.17 : 0.27);
    return (
      <>
        <path {...line} strokeWidth={thin * 1.6} d={`M${x} ${roof}L${top.x} ${top.y}`} />
        <path {...solid} fill={CREAM} d={`M${x - w} ${y}V${roof}H${x + w}V${y}Z`} />
        {windows(x, roof, y, [-0.5 * w, 0, 0.5 * w], u, INK)}
        {arm}
      </>
    );
  }

  return (
    <>
      <path {...line} d={steel(foot, top, 4.6 * u, 9 * u)} />
      {arm}
    </>
  );
}
