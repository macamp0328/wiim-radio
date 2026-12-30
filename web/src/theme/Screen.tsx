import { createContext, type ReactNode, type Ref, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { BackIcon, ChevronIcon } from './icons';
import { KeyLink } from './Key';

export interface ScreenFrameProps {
  ref?: Ref<HTMLElement>;
  /** The heading, and the name of the region for screen readers. */
  title: string;
  /** Small text at the right of the heading ("round the back"). A screen whose words change with
      its data leaves this out and draws a `ScreenAside`. */
  aside?: string;
  /** Where the back crumb goes. Default: the deck. */
  backHref?: string;
  /** What the back crumb says. Default: "Back to the deck". */
  backLabel?: string;
  /** A small key at the end of the heading's line. */
  corner?: ReactNode;
  /** Full bleed, with nothing drawn round it: the feature draws the whole screen, its way back too. */
  bare?: boolean;
  children?: ReactNode;
}

/** The frame's place for a `ScreenAside`: undefined outside a frame, null before it is drawn. */
const AsideSlot = createContext<HTMLElement | null | undefined>(undefined);

/**
 * Small text at the right of the screen's own heading, from inside the screen ("9 saved"). On the
 * bench, where a piece is drawn without its frame, it stands where it is written.
 */
export function ScreenAside({ children }: { children?: ReactNode }) {
  const slot = useContext(AsideSlot);
  if (slot === undefined) return <p className="screen-aside">{children}</p>;
  return slot ? createPortal(children, slot) : null;
}

/**
 * The frame of a screen that stacks over the deck: the faceplate, a heading, a body that
 * scrolls, and the back crumb at the bottom. The shell draws it round each screen, so a
 * feature only draws what goes in the body.
 */
export function ScreenFrame({
  title,
  aside,
  backHref = '#/',
  backLabel = 'Back to the deck',
  corner,
  bare,
  children,
  ref,
}: ScreenFrameProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    // It takes focus when it opens (shell/useScreenNav), so a screen reader hears where it is.
    <section
      ref={ref}
      className="screen"
      aria-label={title}
      data-bare={bare ? 'true' : undefined}
      tabIndex={-1}
    >
      {bare ? null : (
        <header className="screen-head">
          <h2 className="screen-title">{title}</h2>
          {aside ? (
            <span className="screen-aside">{aside}</span>
          ) : (
            <span className="screen-aside" ref={setSlot} />
          )}
          {corner ? <span className="screen-corner">{corner}</span> : null}
        </header>
      )}
      <div className="screen-body">
        <AsideSlot.Provider value={slot}>{children}</AsideSlot.Provider>
      </div>
      {bare ? null : (
        <KeyLink className="screen-back" href={backHref}>
          <BackIcon size={20} />
          {backLabel}
        </KeyLink>
      )}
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
