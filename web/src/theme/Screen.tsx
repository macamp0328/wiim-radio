import type { ReactNode } from 'react';
import { BackIcon, ChevronIcon } from './icons';
import { KeyLink } from './Key';

export interface ScreenFrameProps {
  /** The heading, and the name of the region for screen readers. */
  title: string;
  /** Small text at the right of the heading ("round the back"). */
  aside?: string;
  /** Where the back crumb goes. Default: the deck. */
  backHref?: string;
  /** What the back crumb says. Default: "Back to the deck". */
  backLabel?: string;
  /** Full bleed: no heading and no padding, only the back crumb floating at the bottom. */
  bare?: boolean;
  children?: ReactNode;
}

/**
 * The frame of a screen that stacks over the deck: the faceplate, a heading, a body that
 * scrolls, and the amber back crumb at the bottom. The shell draws it round each screen, so a
 * feature only draws what goes in the body.
 */
export function ScreenFrame({
  title,
  aside,
  backHref = '#/',
  backLabel = 'Back to the deck',
  bare,
  children,
}: ScreenFrameProps) {
  return (
    // It takes focus when it opens (shell/useScreenNav), so a screen reader hears where it is.
    <section
      className="screen"
      aria-label={title}
      data-bare={bare ? 'true' : undefined}
      tabIndex={-1}
    >
      {bare ? null : (
        <header className="screen-head">
          <h2 className="screen-title">{title}</h2>
          {aside ? <span className="screen-aside">{aside}</span> : null}
        </header>
      )}
      <div className="screen-body">{children}</div>
      <KeyLink className="screen-back" tone="amber" href={backHref}>
        <BackIcon size={20} />
        {backLabel}
      </KeyLink>
    </section>
  );
}

export interface LinkRowProps {
  /** The row's name, in the fat round face. */
  title: string;
  /** One line under it, in the terminal face (shown in capitals). */
  sub?: string;
  /** The picture at the left, from the icon set. */
  icon?: ReactNode;
  href: string;
}

/** The row that leads to another screen: a cream key with an icon, a title, a line under it, and an arrow. */
export function LinkRow({ title, sub, icon, href }: LinkRowProps) {
  return (
    <KeyLink className="link-row" href={href}>
      {icon ? <span className="link-row-icon">{icon}</span> : null}
      <span className="link-row-text">
        <span className="link-row-title">{title}</span>
        {sub ? <span className="link-row-sub">{sub}</span> : null}
      </span>
      <span className="link-row-go">
        <ChevronIcon size={16} />
      </span>
    </KeyLink>
  );
}
