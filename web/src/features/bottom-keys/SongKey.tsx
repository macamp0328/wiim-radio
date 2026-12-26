import type { ReactNode } from 'react';
import { Key, type KeyTone } from '../../theme';
import type { SongButtonProps } from './song';

export interface SongKeyProps {
  size: NonNullable<SongButtonProps['size']>;
  className?: string;
  /** The accessible name. */
  name: string;
  /** The word under the icon on the deck. A row key draws the icon alone. */
  word: string;
  icon: ReactNode;
  tone?: KeyTone;
  latched?: boolean;
  busy?: boolean;
  /** Held down as if the finger were still on it: what it was pressed for is on its way. */
  held?: boolean;
  /** Washed out and inert, but still reachable so that its name can say why. */
  unavailable?: boolean;
  onClick: () => void;
  /** Anything that flies out of the key. */
  children?: ReactNode;
}

/** The plastic that Save and Share share, in its deck size and its row size. */
export function SongKey({
  size,
  className,
  name,
  word,
  icon,
  tone,
  latched,
  busy,
  held,
  unavailable,
  onClick,
  children,
}: SongKeyProps) {
  const row = size === 'row';
  return (
    <Key
      className={`bk-song ${row ? 'bk-row' : 'bk-deck'}${className ? ` ${className}` : ''}`}
      depth={row ? 'flat' : 'tall'}
      stack
      tone={tone}
      latched={latched}
      aria-label={name}
      aria-busy={busy || undefined}
      data-pressed={held || undefined}
      aria-disabled={unavailable || undefined}
      onClick={onClick}
    >
      {icon}
      {row ? null : <span>{word}</span>}
      {children}
    </Key>
  );
}
