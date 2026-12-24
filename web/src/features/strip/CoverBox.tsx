// The square at the start of the strip is a small box (#239): the station's logo on one side, the cover
// of the song on the next. cover.ts says when it turns, cover.css how.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { safeHref } from '../../api';
import { stationMark, usePicture, Well } from '../../theme';
import { SMALLEST } from '../player/picture';
import type { Box, Cover, Mark, Side } from './cover';

type At = 'front' | 'next' | 'waiting';

function LogoSide({ mark, at }: { mark: Mark; at?: At }) {
  const href = safeHref(mark.logo);
  // The drawn mark stays until the picture can be painted, so a slow logo is never a blank box.
  const { ready, failed, img } = usePicture(href);
  return (
    <Well tone="white" className="strip-logo" data-at={at}>
      {ready ? null : stationMark(mark.name)}
      {href && !failed ? (
        <img src={href} alt="" data-loaded={ready ? 'true' : undefined} {...img} />
      ) : null}
    </Well>
  );
}

function CoverSide({ cover, at, saw }: { cover: Cover; at: At; saw: Box['saw'] }) {
  const { ready, failed, img } = usePicture(cover.src);
  // A feed may send a dot or a thumbnail, which taped up large would be a smear.
  const [small, setSmall] = useState(false);
  const heard = useRef(saw);
  heard.current = saw;
  useEffect(() => {
    if (ready || failed) heard.current(cover.id, ready && !small);
  }, [ready, failed, small, cover.id]);
  return (
    <Well tone="white" className="strip-logo" data-at={at}>
      <img
        alt=""
        data-cover="true"
        data-loaded="true"
        // A station's cover host has no business knowing who asks.
        referrerPolicy="no-referrer"
        fetchPriority="low"
        {...img}
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          setSmall(Math.min(naturalWidth, naturalHeight) < SMALLEST);
          void img.onLoad(event);
        }}
        src={cover.src}
      />
    </Well>
  );
}

/** The one thing to press on the square: the cover's button, or the logo's way to the screensaver. */
function Press({
  cover,
  up,
  onTap,
  focus,
}: {
  cover: Cover | null;
  up: boolean;
  onTap: () => void;
  /** Set when this goes with the keyboard on it, so that what takes its place has it again. */
  focus: RefObject<boolean>;
}) {
  const el = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const mine = el.current;
    if (focus.current) mine?.focus({ preventScroll: true });
    focus.current = false;
    return () => {
      focus.current = mine !== null && document.activeElement === mine;
    };
  }, [focus]);
  return cover ? (
    <button
      ref={el}
      type="button"
      className="strip-tap"
      aria-label={`Album cover: ${cover.song}`}
      aria-expanded={up}
      onClick={onTap}
    />
  ) : (
    <a ref={el} className="strip-tap strip-saver" href="#/screensaver">
      <span className="visually-hidden">Open the screensaver</span>
    </a>
  );
}

export function CoverBox({
  box,
  up,
  onTap,
  place,
}: {
  box: Box;
  up: boolean;
  onTap: () => void;
  place: RefObject<HTMLDivElement | null>;
}) {
  const focus = useRef(false);
  const sides: [At, Side | null][] = [
    ['front', box.front],
    ['next', box.next],
    ['waiting', box.waiting],
  ];
  const facing = box.next ?? box.front;
  const cover = facing?.kind === 'cover' ? facing : null;
  return (
    <div className="strip-box" ref={place}>
      <div className="strip-turner" aria-hidden="true" data-turning={box.next ? 'true' : undefined}>
        {sides.map(([at, side]) =>
          !side ? null : side.kind === 'cover' ? (
            <CoverSide key={side.id} cover={side} at={at} saw={box.saw} />
          ) : (
            <LogoSide key={side.id} mark={side} at={at} />
          ),
        )}
      </div>
      <Press key={cover ? 'cover' : 'logo'} cover={cover} up={up} onTap={onTap} focus={focus} />
    </div>
  );
}
