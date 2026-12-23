/**
 * The Christmas tree sticker (#34): on a key while the song on now is Christmas music, or while
 * its station has mostly been playing it (#243). A picture only, with no words on screen: the key's
 * spoken name says it.
 */
export function Tree() {
  return (
    <svg className="stkey-tree" viewBox="0 0 24 28" aria-hidden="true" focusable="false">
      <path
        d="M12 3 L18 11 H15.5 L20 17 H17 L22 23 H2 L7 17 H4 L8.5 11 H6 Z"
        fill="#2f8f4e"
        stroke="var(--ink)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect
        x="10"
        y="23"
        width="4"
        height="4"
        fill="#8a5a34"
        stroke="var(--ink)"
        strokeWidth="1.4"
      />
      <circle cx="12" cy="3.4" r="2.6" fill="#ffc93c" stroke="var(--ink)" strokeWidth="1.2" />
      <circle cx="10" cy="13" r="1.5" fill="#ff5d5d" />
      <circle cx="14.5" cy="17.5" r="1.5" fill="#ffd75e" />
      <circle cx="8.5" cy="20" r="1.5" fill="#7fd4ff" />
    </svg>
  );
}
