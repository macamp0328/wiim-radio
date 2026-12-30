import type { ReactNode } from 'react';

// The icon set: one ink line, round ends, on a 24 by 24 grid. Everything stays inside 2.5 to 21.5,
// so icons beside each other look the same size. An icon is never filled at rest, but for Play's
// triangle; the heart fills when a song is saved.
//
// They are decoration: the key or row they sit in carries the name (aria-label or text). See them
// together on the bench (#/bench/theme). The app icon is drawn separately, in web/icons/.

export interface IconProps {
  /** Width and height in px. 19 on a deck key, 24 on a row. */
  size?: number;
}

/** Line weight on the 24 grid. */
const LINE = 2.4;

function Icon({
  size = 19,
  line = LINE,
  className,
  children,
}: IconProps & { line?: number; className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="var(--icon, var(--ink))"
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** Save. Fills dark once the song is saved. */
export function HeartIcon({ filled = false, size }: IconProps & { filled?: boolean }) {
  return (
    <Icon size={size}>
      <path
        d="M12 20.5C5 15.5 3 12 3 8.8 3 6 5.1 4 7.7 4c1.7 0 3.3.9 4.3 2.4C13 4.9 14.6 4 16.3 4 18.9 4 21 6 21 8.8c0 3.2-2 6.7-9 11.7Z"
        fill={filled ? 'var(--ink)' : 'none'}
      />
    </Icon>
  );
}

export function ShareIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M12 15V4M12 4L7.5 8.5M12 4l4.5 4.5M5 13v7h14v-7" />
    </Icon>
  );
}

/** Last 10: a clock running backwards. */
export function Last10Icon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M4.2 8.5A8.6 8.6 0 1 1 3.5 13.2M3.6 3.7v5h5M12 7.7v4.8l3.3 2" />
    </Icon>
  );
}

/** The Guide: two rows of shows, of different lengths. */
export function GuideIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="2.8" y="4" width="18.4" height="16" rx="3" />
      <path d="M2.8 12h18.4M14.5 4v8M9 12v8" />
    </Icon>
  );
}

export function StopIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
    </Icon>
  );
}

/** Play. */
export function PlayIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M7.5 5v14l12-7Z" fill="var(--ink)" />
    </Icon>
  );
}

/** More: three dots. */
export function MoreIcon({ size }: IconProps) {
  return (
    <Icon size={size} line={4.8}>
      <path d="M4.9 12h.01M12 12h.01M19.1 12h.01" />
    </Icon>
  );
}

/** The signal map: a pin. */
export function MapIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M12 21.2C7.2 16.2 5 13 5 9.8a7 7 0 0 1 14 0c0 3.2-2.2 6.4-7 11.4Z" />
      <circle cx="12" cy="9.7" r="2.2" />
    </Icon>
  );
}

/** Status: a speaker, which is what it is about. */
export function StatusIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="5" y="2.8" width="14" height="18.4" rx="3" />
      <circle cx="12" cy="14.8" r="3" />
      <path d="M12 7.3h.01" />
    </Icon>
  );
}

/**
 * Google's Cast button, the one drawing here that is not ours: Google's terms want theirs. The shapes are those of its own
 * script (`cast_framework.js`, `google-cast-launcher`), so do not redraw them. The box is filled while the TV has the sound,
 * and the waves come one after another while it is on its way (parts.css).
 */
export function CastIcon({
  on = false,
  waiting = false,
  size = 19,
}: IconProps & { on?: boolean; waiting?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="icon cast-icon"
      data-waiting={waiting || undefined}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="var(--icon, var(--ink))"
    >
      <path d="M1,18 L1,21 L4,21 C4,19.3 2.66,18 1,18 L1,18 Z" />
      <path d="M1,14 L1,16 C3.76,16 6,18.2 6,21 L8,21 C8,17.13 4.87,14 1,14 L1,14 Z" />
      <path d="M1,10 L1,12 C5.97,12 10,16.0 10,21 L12,21 C12,14.92 7.07,10 1,10 L1,10 Z" />
      <path d="M21,3 L3,3 C1.9,3 1,3.9 1,5 L1,8 L3,8 L3,5 L21,5 L21,19 L14,19 L14,21 L21,21 C22.1,21 23,20.1 23,19 L23,5 C23,3.9 22.1,3 21,3 L21,3 Z" />
      {on ? <path d="M5,7 L5,8.63 C8,8.6 13.37,14 13.37,17 L19,17 L19,7 Z" /> : null}
    </svg>
  );
}

/** YouTube Music: a note. Not their logo, which is not ours to draw. */
export function NoteIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M9 17.3V5.8l10.5-2.3v11.5" />
      <circle cx="6.5" cy="17.3" r="2.5" />
      <circle cx="17" cy="15" r="2.5" />
    </Icon>
  );
}

/** Full screen: a phone. */
export function PhoneIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="6" y="2.8" width="12" height="18.4" rx="3" />
      <path d="M11 17.5h2" />
    </Icon>
  );
}

export function CloseIcon({ size }: IconProps) {
  return (
    <Icon size={size} line={3.6}>
      <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />
    </Icon>
  );
}

/** "Goes somewhere", at the end of a row. A row that opens turns it with CSS. */
export function ChevronIcon({ size }: IconProps) {
  return (
    <Icon size={size} line={3.6}>
      <path d="M8.5 5l7 7-7 7" />
    </Icon>
  );
}

/** Back. */
export function BackIcon({ size }: IconProps) {
  return (
    <Icon size={size} line={3}>
      <path d="M20.5 12h-16M11 5.5L4.5 12l6.5 6.5" />
    </Icon>
  );
}
