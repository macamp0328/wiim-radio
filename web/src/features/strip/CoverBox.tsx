// The square at the start of the strip is a small box (#239): the station's logo on one side, the cover
// of the song on the next. cover.ts says when it turns, cover.css how.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { safeHref } from '../../api';
import { stationMark, usePicture, Well } from '../../theme';
import { SMALLEST } from '../player/picture';
import { type Box, type Cover, type Mark, missed, type Side, TURN_MS } from './cover';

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
  // Told again when it changes place: one that was turned away and is wanted back is not loaded again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` is why it is told again
  useEffect(() => {
    if (failed) missed(cover);
    if (ready || failed) heard.current(cover.id, ready && !small);
  }, [ready, failed, small, cover.id, at]);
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

/**
 * What stands in one place by turns (Play, the logo's link, the cover's button) hands the keyboard on:
 * when one goes with the focus on it, the next has it. With no focus there, nobody's is moved.
 */
export function useHandOn<T extends HTMLElement>(focus: RefObject<boolean>): RefObject<T | null> {
  const el = useRef<T>(null);
  useLayoutEffect(() => {
    const mine = el.current;
    if (focus.current) mine?.focus({ preventScroll: true });
    focus.current = false;
    return () => {
      focus.current = mine !== null && document.activeElement === mine;
    };
  }, [focus]);
  return el;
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
  focus: RefObject<boolean>;
}) {
  const el = useHandOn<HTMLButtonElement & HTMLAnchorElement>(focus);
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
  focus,
}: {
  box: Box;
  up: boolean;
  onTap: () => void;
  place: RefObject<HTMLDivElement | null>;
  /** The keyboard was on what stood here before (`useHandOn`). */
  focus: RefObject<boolean>;
}) {
  const sides: [At, Side | null][] = [
    ['front', box.front],
    ['next', box.next],
    ['waiting', box.waiting],
  ];
  const facing = box.next ?? box.front;
  const facingId = facing?.id ?? null;
  // The two sides do different things. A press meant for the side that is leaving does neither, and
  // does not reach the strip under it: it was for what stood there before. The same when it does not turn.
  const last = useRef(facingId);
  const changed = useRef(Number.NEGATIVE_INFINITY);
  const pressed = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (last.current && facingId && last.current !== facingId) changed.current = performance.now();
    last.current = facingId;
  }, [facingId]);
  const tooSoon = (byPointer: boolean) => {
    const at = (byPointer && pressed.current) || performance.now();
    return !up && at < changed.current + TURN_MS;
  };
  const cover = facing?.kind === 'cover' ? facing : null;
  return (
    <div
      className="strip-box"
      ref={place}
      onPointerDownCapture={() => {
        pressed.current = performance.now();
      }}
      onClickCapture={(event) => {
        if (!tooSoon(event.detail > 0)) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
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
