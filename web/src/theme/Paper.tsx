import type { ElementType, HTMLAttributes, Ref } from 'react';

export type PaperProps = HTMLAttributes<HTMLElement> & {
  /** The sheet's heading, in handwriting with a ruled line under it. */
  title?: string;
  as?: ElementType;
  ref?: Ref<HTMLElement>;
};

/** The handwritten sheet: pale paper, ink outline, a hard shadow, Caveat type. */
export function Paper({ title, as: Tag = 'section', className, children, ...rest }: PaperProps) {
  return (
    <Tag className={className ? `paper ${className}` : 'paper'} {...rest}>
      {title ? <h3 className="paper-title">{title}</h3> : null}
      {children}
    </Tag>
  );
}

/** One ruled line on the paper. */
export function PaperRow({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={className ? `paper-row ${className}` : 'paper-row'} {...rest} />;
}
