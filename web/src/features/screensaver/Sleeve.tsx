// The cover of the song you hear, as large as the map and in its place: the two take turns (option D of
// docs/design/drawings/239-cover-home). The sunburst stays behind both. A song without a cover, and a
// station being tuned to, has only the map.
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { usePicture } from '../../theme';
import { SMALLEST } from '../player/picture';
import { type Cover, missed } from '../strip/cover';

/** The map comes first with every song, so that nobody opens this screen to find the faces gone. */
export const FIRST_MS = 6_000;
/** After that, how long each of the two stays. */
export const TURN_EVERY_MS = 30_000;
/** One change (--saver-swap in screensaver.css). */
export const SWAP_MS = 700;

export interface Turns {
  /** The cover is in front, and the map is away. */
  up: boolean;
  /** When the two last changed places, by `Date.now()`. */
  changed: { readonly current: number };
  cover: Cover | null;
  /** For the cover's <img>, or null when it cannot be had. */
  img: ReturnType<typeof usePicture>['img'] | null;
}

/** Somebody is among the faces with the keyboard: the map stays where it is. */
const choosing = () => document.querySelector('.saver [data-face]:focus-visible') !== null;

/** Whose turn it is. `held` (the bench) keeps the cover up from the moment it can be painted. */
export function useTurns(cover: Cover | null, held = false): Turns {
  const { ready, failed, img } = usePicture(cover?.src ?? null);
  // A feed may send a dot or a thumbnail, which this large would be a smear.
  const [small, setSmall] = useState<string | null>(null);
  const [up, setUp] = useState(false);
  const [, again] = useState(0);
  const changed = useRef(Number.NEGATIVE_INFINITY);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a cover is known by its id
  useEffect(() => {
    if (!cover || !failed) return;
    missed(cover);
    again((n) => n + 1); // a larger copy that is not there: the feed's own is asked for instead
  }, [cover?.id, failed]);

  const good = cover !== null && ready && small !== cover.src;
  const id = good ? cover.id : null;
  useEffect(() => {
    if (id === null || held) return;
    let front = false;
    const turn = () => {
      if (front || !choosing()) {
        front = !front;
        changed.current = Date.now();
        setUp(front);
      }
      timer = setTimeout(turn, TURN_EVERY_MS);
    };
    let timer = setTimeout(turn, FIRST_MS);
    return () => {
      clearTimeout(timer);
      if (front) changed.current = Date.now();
      setUp(false);
    };
  }, [id, held]);

  return {
    up: good && (up || held),
    changed,
    cover,
    img:
      cover && !failed
        ? {
            ...img,
            onLoad: async (event: SyntheticEvent<HTMLImageElement>) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (Math.min(naturalWidth, naturalHeight) < SMALLEST) setSmall(cover.src);
              await img.onLoad(event);
            },
          }
        : null,
  };
}

/** Decoration for a screen reader: the song is in the words beside it. */
export function Sleeve({ cover, img }: Turns) {
  if (!cover || !img) return null;
  return (
    <div className="saver-sleeve" key={cover.id} aria-hidden="true">
      {/* A station's cover host has no business knowing who asks. */}
      <img alt="" referrerPolicy="no-referrer" fetchPriority="low" {...img} src={cover.src} />
    </div>
  );
}
