/** The road trip's sign on the key that opens it: its rider and bike (paint.ts), standing still. */
export function RiderIcon({ size = 30 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="-23 -32 46 52"
      width={size}
      height={size}
      fill="none"
      stroke="var(--ink)"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="-12.5" cy="9" r="8" />
      <circle cx="12.5" cy="9" r="8" />
      <path
        d="M-12.5 9L-6 -2L7 -2L-1 9ZM-6 -2L-1 9M12.5 9L6.5 -4.5L10 -6.5M-9.5 -4.5L-3.5 -4.5"
        strokeWidth={2.4}
      />
      <path d="M-6.5 -7.5L2.2 .4L3.2 9M-6.5 -7.5L-.6 0L-5.2 9M-6.5 -7.5L2 -17.5M1 -16L3.8 -9.6L9.5 -7" />
      <circle cx="5" cy="-23.5" r="5.6" strokeWidth={2.4} />
      <path d="M-1.4 -24.5A6.4 6.4 0 0 1 11.4 -25.5Z" fill="var(--ink)" strokeWidth={2.4} />
    </svg>
  );
}
