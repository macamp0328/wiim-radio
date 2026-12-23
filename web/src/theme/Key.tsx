import type { AnchorHTMLAttributes, ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { type StationLook, stationStyle } from './station';

/**
 * Plain plastic. Only the stations have colour (#228): a page key is `cream`, `red` is Stop's
 * alone, `white` is a latched Save and `ink` a key that asks to be pressed again or to try again.
 */
export type KeyTone = 'cream' | 'red' | 'white' | 'ink';

/**
 * How deep the key is.
 *   deep  a station key: 17 px of side, latches 12 px down
 *   tall  the default: bottom keys, list rows, Back (13 px of side, latches 9 px)
 *   low   the More key, inline buttons (9 px of side, presses 4 px)
 *   flat  the small square keys on a list row: Save, Share, Play (5 px of side)
 */
export type KeyDepth = 'deep' | 'tall' | 'low' | 'flat';

interface KeyLook {
  /** Colour of the plastic. Ignored when `station` is given. */
  tone?: KeyTone;
  /**
   * A station's look (`station.look` as it comes, or null for none): the key takes that station's
   * colours, or neutral cream when it has no look. Leave it out for a plain key.
   */
  station?: StationLook | null;
  depth?: KeyDepth;
  /**
   * Latched: the key stays down (a playing station, a stopped Stop, a saved Save). Passing a
   * boolean also sets `aria-pressed`, so the state is not colour alone. Leave it out for a key
   * that does not stay down.
   */
  latched?: boolean;
  /** Icon above the label (Save, Share) instead of side by side. */
  stack?: boolean;
  /** `name` is the fat round face (default), `label` is the terminal face (SAVE, SHARE). */
  font?: 'name' | 'label';
  /** Drop the space under the key that its side needs (when a parent already makes room). */
  flush?: boolean;
  children?: ReactNode;
}

function keyProps({
  tone,
  station,
  depth = 'tall',
  latched,
  stack,
  font = 'name',
  flush,
  className,
  style,
}: KeyLook & { className?: string; style?: CSSProperties }) {
  const merged: CSSProperties = {
    ...(station !== undefined ? stationStyle(station) : null),
    ...(flush ? { margin: 0 } : null),
    ...style,
  };
  return {
    className: className ? `key ${className}` : 'key',
    style: Object.keys(merged).length ? merged : undefined,
    'data-tone': station !== undefined ? 'station' : (tone ?? 'cream'),
    'data-depth': depth,
    'data-latched': latched === undefined ? undefined : String(latched),
    'data-stack': stack ? 'true' : undefined,
    'data-font': font === 'label' ? 'label' : undefined,
    'aria-pressed': latched,
  } as const;
}

export type KeyProps = KeyLook & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>;

/**
 * The 3D key: a real `<button>`. Raised at rest, pressed in while a finger is on it, latched
 * down when `latched`, faded when `disabled`. Always shows a focus ring from the keyboard.
 */
export function Key({
  tone,
  station,
  depth,
  latched,
  stack,
  font,
  flush,
  className,
  style,
  type = 'button',
  children,
  ...rest
}: KeyProps) {
  return (
    <button
      type={type}
      {...keyProps({ tone, station, depth, latched, stack, font, flush, className, style })}
      {...rest}
    >
      {children}
    </button>
  );
}

export type KeyLinkProps = Omit<KeyLook, 'latched'> &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> & { href: string };

/** The same key as a link, for one that goes to another screen (`#/more`). */
export function KeyLink({
  tone,
  station,
  depth,
  stack,
  font,
  flush,
  className,
  style,
  children,
  ...rest
}: KeyLinkProps) {
  const { 'aria-pressed': _unused, ...own } = keyProps({
    tone,
    station,
    depth,
    stack,
    font,
    flush,
    className,
    style,
  });
  return (
    <a {...own} {...rest}>
      {children}
    </a>
  );
}
