// The pictures at the knobs' ends, and the key to the screen: line drawings in ink.
import type { ReactNode } from 'react';

const drawing = (d: ReactNode, width = 34) => (
  <svg
    viewBox="0 0 40 34"
    width={width}
    height={(width * 34) / 40}
    aria-hidden="true"
    focusable="false"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {d}
  </svg>
);

export const TeaIcon = () =>
  drawing(
    <>
      <path d="M8 16h20v6a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" />
      <path d="M28 18h3a3.5 3.5 0 0 1 0 7h-4M4 32h29M14 4c-3 3 3 4 0 8M22 4c-3 3 3 4 0 8" />
    </>,
  );

export const BoilerIcon = () =>
  drawing(
    <>
      <path d="M17 10h16v22H17zM33 15h2a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-2M3 20h9l-1.5 12h-6z" />
      <path d="M17 10c-2-6 5-8 8-5 3-4 10-2 8 5M22 17v9M28 17v9" />
    </>,
  );

export const TuneIcon = () =>
  drawing(
    <>
      <path d="M14 26V7l20-4v19" />
      <ellipse cx="9" cy="27" rx="5" ry="4" />
      <ellipse cx="29" cy="23" rx="5" ry="4" />
    </>,
  );

export const WhatIcon = () =>
  drawing(
    <>
      <circle cx="15" cy="19" r="13" />
      <circle cx="15" cy="19" r="3" />
      <path d="M29 6c0-5 8-5 8 0 0 4-4 3-4 8M33 20v.5" />
    </>,
  );

export function KnobIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    >
      <circle cx="12" cy="13" r="8" />
      <path d="M12 13l4-4M12 1v2M3 4l1.5 1.5M21 4l-1.5 1.5" />
    </svg>
  );
}
