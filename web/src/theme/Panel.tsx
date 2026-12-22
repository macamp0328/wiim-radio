import type { ElementType, HTMLAttributes } from 'react';

/**
 * panel  the inset cream panel (a block of rows on a screen)
 * strip  the slim now-playing strip's plate
 * tray   the dark well the station keys sit in
 */
export type PanelTone = 'panel' | 'strip' | 'tray';

export type PanelProps = HTMLAttributes<HTMLElement> & {
  tone?: PanelTone;
  /** The element to draw: `section` by default. */
  as?: ElementType;
};

/** An inset panel: 3 px ink outline, a soft inner shadow at the top, a pale edge underneath. */
export function Panel({ tone = 'panel', as: Tag = 'section', className, ...rest }: PanelProps) {
  return <Tag className={className ? `panel ${className}` : 'panel'} data-tone={tone} {...rest} />;
}

export type WellTone = 'dark' | 'white';

export type WellProps = HTMLAttributes<HTMLElement> & {
  /** dark: the black readout (green type); white: the pale square a logo sits in. */
  tone?: WellTone;
  as?: ElementType;
};

/** A well set into a key or a strip: the dark readout box, or the white logo square. */
export function Well({ tone = 'dark', as: Tag = 'div', className, ...rest }: WellProps) {
  return <Tag className={className ? `well ${className}` : 'well'} data-tone={tone} {...rest} />;
}

/** Type in a dark well: song titles are green, artists are teal. */
export function Readout({
  tone = 'green',
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: 'green' | 'teal' | 'cream' | 'sand' }) {
  return (
    <span className={className ? `readout ${className}` : 'readout'} data-tone={tone} {...rest} />
  );
}
