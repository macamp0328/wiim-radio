import { type PointerEvent, useRef } from 'react';

/** How far a finger moves, in CSS pixels, before a press on a knob is a turn and not a tap: a thumb's
    tap often rolls a few. */
const SLOP = 8;
/** One tap, on the side the knob should go to. */
const TAP = 12;
/** One press of an arrow, and of Page Up or Down. */
const STEP = 5;
const PAGE = 20;

const RIDGES = Array.from({ length: 28 }, (_, i) => ({
  x: Math.round((60 + 41 * Math.sin((i * Math.PI) / 14)) * 10) / 10,
  y: Math.round((60 - 41 * Math.cos((i * Math.PI) / 14)) * 10) / 10,
}));
const MARKS = [-135, -90, -45, 0, 45, 90, 135];

const bounded = (v: number) => Math.round(Math.min(100, Math.max(0, v)));

/**
 * A knob between two ends, 0 to 100. A finger turns it (to the right or upwards is more) or taps a
 * side of it. A keyboard and a screen reader get an ordinary slider, laid over it unseen.
 */
export function Knob({
  value,
  label,
  valueText,
  onTurn,
}: {
  value: number;
  label: string;
  /** The value in words. */
  valueText: string;
  onTurn: (value: number) => void;
}) {
  const drag = useRef<{ x: number; y: number; from: number; turned: boolean } | null>(null);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, from: value, turned: false };
    // A turn goes on after the finger has slid off the knob. A browser may refuse to say so.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const right = e.clientX - d.x;
    const up = d.y - e.clientY;
    // However it went: a slide down and to the right turns nothing, and is still not a tap.
    d.turned ||= Math.hypot(right, up) > SLOP;
    if (d.turned) onTurn(bounded(d.from + (right + up) * 0.7));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.turned) return;
    const box = e.currentTarget.getBoundingClientRect();
    onTurn(bounded(value + (e.clientX < box.left + box.width / 2 ? -TAP : TAP)));
  };
  return (
    <div
      className="knob"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
        {MARKS.map((turn) => (
          <path key={turn} className="knob-mark" d="M60 3v7" transform={`rotate(${turn} 60 60)`} />
        ))}
        <g className="knob-turns" style={{ rotate: `${-135 + value * 2.7}deg` }}>
          {RIDGES.map((r) => (
            <circle key={`${r.x} ${r.y}`} className="knob-ridge" cx={r.x} cy={r.y} r="4" />
          ))}
          <circle className="knob-cap" cx="60" cy="60" r="41" />
          <circle className="knob-face" cx="60" cy="60" r="31" />
          <path className="knob-pointer" d="M60 32v19" />
        </g>
      </svg>
      <input
        type="range"
        className="knob-slider"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-label={label}
        aria-valuetext={valueText}
        onChange={(e) => onTurn(bounded(Number(e.currentTarget.value)))}
        onKeyDown={(e) => {
          const by = {
            ArrowLeft: -STEP,
            ArrowDown: -STEP,
            ArrowRight: STEP,
            ArrowUp: STEP,
            PageDown: -PAGE,
            PageUp: PAGE,
          }[e.key];
          if (by === undefined) return;
          e.preventDefault();
          onTurn(bounded(value + by));
        }}
      />
    </div>
  );
}
