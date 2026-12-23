// Eyes and mouths for the screensaver's faces (#195). Everything is drawn in a 100 by 100 box.
export const INK = 'var(--ink)';
export const WHITE = '#fffdf6';
export const TONGUE = 'oklch(0.68 0.19 20)';

/** Outlined with the page's ink; `faces.css` sets how thick. */
export const outlined = (d: string, fill: string, key?: string) => (
  <path key={key} className="face-line" d={d} fill={fill} />
);

export function Stroke({ d, width = 6 }: { d: string; width?: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={INK}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export function Dot({
  x,
  y,
  rx,
  ry = rx,
  fill = INK,
}: {
  x: number;
  y: number;
  rx: number;
  ry?: number;
  fill?: string;
}) {
  return <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} />;
}

export type EyeKind = 'dot' | 'tall' | 'lid' | 'shut' | 'happy' | 'level';

/** A pair of eyes: their middle, half the gap between them, and their size. */
export function Eyes({
  kind,
  x,
  y,
  gap,
  size = 1,
}: {
  kind: EyeKind;
  x: number;
  y: number;
  gap: number;
  size?: number;
}) {
  const z = size;
  const one = (at: number) => {
    switch (kind) {
      case 'tall':
        return <Dot x={at} y={y} rx={5.5 * z} ry={9 * z} />;
      case 'lid':
        return (
          <>
            <path
              d={`M${at - 10 * z} ${y - 2 * z}H${at + 10 * z}A10 10 0 0 1 ${at - 10 * z} ${y - 2 * z}Z`}
              fill={INK}
            />
            <Stroke d={`M${at - 12 * z} ${y - 3 * z}H${at + 12 * z}`} width={5 * z} />
          </>
        );
      case 'shut':
        return (
          <Stroke d={`M${at - 9 * z} ${y}Q${at} ${y + 9 * z} ${at + 9 * z} ${y}`} width={6 * z} />
        );
      case 'happy':
        return (
          <Stroke
            d={`M${at - 9 * z} ${y + 4 * z}Q${at} ${y - 10 * z} ${at + 9 * z} ${y + 4 * z}`}
            width={6 * z}
          />
        );
      case 'level':
        return (
          <>
            <Dot x={at} y={y + 2} rx={5.5 * z} />
            <Stroke d={`M${at - 9 * z} ${y - 9 * z}H${at + 9 * z}`} width={5 * z} />
          </>
        );
      default:
        return <Dot x={at} y={y} rx={6 * z} />;
    }
  };
  return (
    <g className="face-eyes">
      <g>{one(x - gap)}</g>
      <g>{one(x + gap)}</g>
    </g>
  );
}

export type MouthKind = 'smile' | 'o' | 'teeth' | 'smirk' | 'flat' | 'horn' | 'tongue' | 'aria';

/** At rest a small sign of the voice; singing, the same mouth open. */
export function Mouth({
  kind,
  x,
  y,
  size: z,
  singing,
}: {
  kind: MouthKind;
  x: number;
  y: number;
  size: number;
  singing: boolean;
}) {
  const origin = (at = y) => ({ transformOrigin: `${x}px ${at}px` });
  const open = (rx: number, ry: number, tongue = false) => (
    <g className="face-mouth" style={origin()}>
      <Dot x={x} y={y} rx={rx * z} ry={ry * z} />
      {tongue ? (
        <Dot x={x} y={y + ry * z * 0.55} rx={rx * z * 0.6} ry={ry * z * 0.3} fill={TONGUE} />
      ) : null}
    </g>
  );
  const curve = (d: string) => <Stroke d={d} width={6 * z} />;
  switch (kind) {
    case 'smile':
      return singing ? (
        <g className="face-mouth" style={origin(y - 6 * z)}>
          <path
            d={`M${x - 15 * z} ${y - 6 * z}H${x + 15 * z}Q${x + 13 * z} ${y + 16 * z} ${x} ${y + 16 * z}Q${x - 13 * z} ${y + 16 * z} ${x - 15 * z} ${y - 6 * z}Z`}
            fill={INK}
          />
          <Dot x={x} y={y + 10 * z} rx={7 * z} ry={4 * z} fill={TONGUE} />
        </g>
      ) : (
        curve(`M${x - 13 * z} ${y - 3 * z}Q${x} ${y + 10 * z} ${x + 13 * z} ${y - 3 * z}`)
      );
    case 'teeth':
      return singing ? (
        <g className="face-mouth" style={origin(y - 7 * z)}>
          <path
            d={`M${x - 17 * z} ${y - 7 * z}H${x + 17 * z}V${y + 4 * z}Q${x + 15 * z} ${y + 16 * z} ${x} ${y + 16 * z}Q${x - 15 * z} ${y + 16 * z} ${x - 17 * z} ${y + 4 * z}Z`}
            fill={INK}
          />
          <path
            d={`M${x - 13 * z} ${y - 5 * z}H${x + 13 * z}V${y + z}H${x - 13 * z}Z`}
            fill={WHITE}
          />
        </g>
      ) : (
        <>
          <path
            d={`M${x - 17 * z} ${y - 6 * z}H${x + 17 * z}Q${x + 15 * z} ${y + 10 * z} ${x} ${y + 10 * z}Q${x - 15 * z} ${y + 10 * z} ${x - 17 * z} ${y - 6 * z}Z`}
            fill={INK}
          />
          <path
            d={`M${x - 12 * z} ${y - 3 * z}H${x + 12 * z}V${y + 2 * z}H${x - 12 * z}Z`}
            fill={WHITE}
          />
        </>
      );
    case 'smirk':
      return singing ? (
        <g transform={`translate(${5 * z} 0)`}>{open(8, 10)}</g>
      ) : (
        curve(`M${x - 9 * z} ${y + 2 * z}Q${x + 4 * z} ${y + 5 * z} ${x + 13 * z} ${y - 6 * z}`)
      );
    case 'flat':
      return singing ? (
        <g className="face-mouth face-talk" style={origin()}>
          <rect x={x - 13 * z} y={y - 6 * z} width={26 * z} height={13 * z} rx={6 * z} fill={INK} />
        </g>
      ) : (
        curve(`M${x - 11 * z} ${y}H${x + 11 * z}`)
      );
    case 'horn':
      return singing ? (
        <>
          {open(11, 12)}
          <Dot x={x - 25 * z} y={y - 1} rx={8 * z} ry={7 * z} fill={WHITE} />
          <Dot x={x + 25 * z} y={y - 1} rx={8 * z} ry={7 * z} fill={WHITE} />
        </>
      ) : (
        <Dot x={x} y={y} rx={6 * z} />
      );
    case 'tongue':
      return singing ? (
        open(14, 13, true)
      ) : (
        <>
          {curve(`M${x - 14 * z} ${y - 4 * z}Q${x} ${y + 7 * z} ${x + 14 * z} ${y - 4 * z}`)}
          <path
            d={`M${x} ${y + 2 * z}h${10 * z}v${6 * z}a${5 * z} ${5 * z} 0 0 1 ${-10 * z} 0z`}
            fill={TONGUE}
            stroke={INK}
            strokeWidth={4 * z}
          />
        </>
      );
    case 'aria':
      return singing ? open(8, 14) : <Dot x={x} y={y} rx={4.5 * z} ry={5.5 * z} />;
    default:
      return singing ? open(9, 13) : <Dot x={x} y={y} rx={5.5 * z} ry={6.5 * z} />;
  }
}
