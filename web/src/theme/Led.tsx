import type { CSSProperties } from 'react';

export type LedTone = 'green' | 'amber' | 'red' | 'off';

export interface LedProps {
  tone?: LedTone;
  /** Diameter in px. 13 for a status lamp (default), 10 for a key's lamp. */
  size?: number;
  /** Blinks, for something live that is not ready yet. Only live things move. */
  blink?: boolean;
  /** Set when the lamp is the only thing that says the state; otherwise it is decoration. */
  label?: string;
  className?: string;
}

/** A little lamp: green, amber, red, or off. Colour is never the only word: pair it with text. */
export function Led({ tone = 'off', size, blink, label, className }: LedProps) {
  const style = size ? ({ '--led-size': `${size}px` } as CSSProperties) : undefined;
  return (
    <i
      className={className ? `led ${className}` : 'led'}
      data-tone={tone}
      data-blink={blink ? 'true' : undefined}
      style={style}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  );
}
