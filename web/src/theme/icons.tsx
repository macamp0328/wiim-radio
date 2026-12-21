// The two little pictures the deck and the lists share. Drawn with the same 2.2 px ink line as
// the sketches. They are decoration: the key they sit in carries the name (aria-label or text).

export function HeartIcon({ filled = false, size = 19 }: { filled?: boolean; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size}>
      <path
        d="M12 20.5C5 15.5 3 12 3 8.8 3 6 5.1 4 7.7 4c1.7 0 3.3.9 4.3 2.4C13 4.9 14.6 4 16.3 4 18.9 4 21 6 21 8.8c0 3.2-2 6.7-9 11.7Z"
        fill={filled ? 'var(--heart)' : 'none'}
        stroke="var(--ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShareIcon({ size = 19 }: { size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size}>
      <path
        d="M12 15V4M12 4L7.5 8.5M12 4l4.5 4.5M5 13v7h14v-7"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
