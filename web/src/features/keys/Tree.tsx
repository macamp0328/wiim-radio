/**
 * The Christmas tree sticker (#34): on a key while the song on now is Christmas music, or while
 * its station has mostly been playing it (#243). A picture only, with no words on screen: the key's
 * spoken name says it. Its lights are lit: each is a bright bulb in a paler ring of its own colour,
 * and the star has a warm glow behind it. Nothing in it moves.
 */
const LIGHTS = [
  { x: 11, y: 11.4, bulb: '#ff3b4e', ring: '#ffb3ba' },
  { x: 14.6, y: 15.2, bulb: '#ffe03d', ring: '#fff6b8' },
  { x: 8.6, y: 17, bulb: '#3fc8ff', ring: '#c4efff' },
  { x: 17, y: 20.6, bulb: '#ff3b4e', ring: '#ffb3ba' },
  { x: 11.8, y: 20.6, bulb: '#ffe03d', ring: '#fff6b8' },
  { x: 6.4, y: 21, bulb: '#ff6ad5', ring: '#ffd0f2' },
];

export function Tree() {
  return (
    <svg className="stkey-tree" viewBox="0 0 24 28" aria-hidden="true" focusable="false">
      <circle cx="12" cy="3.6" r="6" fill="#ffe03d" opacity="0.35" />
      <rect
        x="10"
        y="23"
        width="4"
        height="4"
        fill="#b8713a"
        stroke="var(--ink)"
        strokeWidth="1.2"
      />
      <path
        d="M12 3 L18 11 H15.5 L20 17 H17 L22 23 H2 L7 17 H4 L8.5 11 H6 Z"
        fill="#1fc25a"
        stroke="var(--ink)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {LIGHTS.map(({ x, y, bulb, ring }) => (
        <circle
          key={`${x} ${y}`}
          cx={x}
          cy={y}
          r="1.5"
          fill={bulb}
          stroke={ring}
          strokeWidth="0.7"
        />
      ))}
      <path
        d="M12 -0.4 L13.3 2.2 L16.2 2.6 L14.1 4.6 L14.6 7.5 L12 6.1 L9.4 7.5 L9.9 4.6 L7.8 2.6 L10.7 2.2 Z"
        fill="#ffe03d"
        stroke="var(--ink)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
