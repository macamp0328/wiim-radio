/** The screensaver's sign on the keys that open it: one of its faces, drawn like the theme's icons. */
export function FaceIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="var(--ink)"
      strokeWidth={2.4}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8.8 9.6h.1M15.1 9.6h.1" strokeWidth={3} />
      <ellipse cx="12" cy="15.2" rx="1.7" ry="2.1" />
    </svg>
  );
}
