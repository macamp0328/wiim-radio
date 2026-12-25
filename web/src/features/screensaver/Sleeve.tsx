// The cover of the song you hear, as large as the map and in its place: the two take turns (option D of
// docs/design/drawings/239-cover-home). The sunburst stays behind both. A song without a cover, and a
// station being tuned to, has only the map.
//
// The change is the sky's (sky.ts): night falls over the map from the east, face by face, and the cover comes
// up from where the listener's sun or moon really stands, round as they are, and lands as a sleeve. It goes
// down in the west, and the faces wake from the east. screensaver.css says how.
import { type SyntheticEvent, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { usePicture } from '../../theme';
import { SMALLEST } from '../player/picture';
import { type Cover, missed } from '../strip/cover';
import { moonShade, type Sky } from './sky';

/** The map comes first with every song, so that nobody opens this screen to find the faces gone. */
export const FIRST_MS = 6_000;
/** After that, how long each of the two stays. */
export const TURN_EVERY_MS = 30_000;
/** The cover coming up, the last of the faces to the last of the shine (screensaver.css has the same times). */
export const RISE_MS = 3_000;
/** The cover going down, until the last face is back. */
export const SET_MS = 2_200;
/** Of that, how long a press may still have been meant for the cover. */
const AIMED_MS = 1_000;

export interface Turns {
  /** The cover is in front, and the map is away. */
  up: boolean;
  /** How many times they have changed places. */
  changes: number;
  /** While they change: a press that began in here was aimed at what was there before. By `Date.now()`. */
  unsure: { readonly current: { from: number; until: number } };
  /** The map comes back at once: somebody reaches for the faces with the keyboard. */
  toMap: () => void;
  cover: Cover | null;
  /** For the cover's <img>, or null when it cannot be had. */
  img: ReturnType<typeof usePicture>['img'] | null;
}

/** Somebody is among the faces with the keyboard: the map stays where it is. */
const choosing = () => document.querySelector('.saver [data-face]:focus-visible') !== null;

/** The bench: the cover up for good from the moment it can be painted, or the turns at another pace. */
export interface Pace {
  held?: boolean;
  first?: number;
  every?: number;
}

/** Whose turn it is. */
export function useTurns(
  cover: Cover | null,
  { held = false, first = FIRST_MS, every = TURN_EVERY_MS }: Pace = {},
): Turns {
  const { ready, failed, img } = usePicture(cover?.src ?? null);
  // A feed may send a dot or a thumbnail, which this large would be a smear.
  const [small, setSmall] = useState<string | null>(null);
  const [up, setUp] = useState(false);
  const [, again] = useState(0);
  const [called, setCalled] = useState(0);
  const [changes, setChanges] = useState(0);
  const unsure = useRef({ from: 0, until: 0 });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a cover is known by its id
  useEffect(() => {
    if (!cover || !failed) return;
    missed(cover);
    again((n) => n + 1); // a larger copy that is not there: the feed's own is asked for instead
  }, [cover?.id, failed]);

  const good = cover !== null && ready && small !== cover.src;
  const id = good ? cover.id : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `called` starts the turns again, map first
  useEffect(() => {
    if (id === null || held) return;
    let front = false;
    const change = (to: boolean) => {
      front = to;
      const from = Date.now();
      unsure.current = { from, until: from + (to ? RISE_MS : AIMED_MS) };
      setUp(to);
      setChanges((n) => n + 1);
    };
    const turn = () => {
      if (front || !choosing()) change(!front);
      timer = setTimeout(turn, every);
    };
    let timer = setTimeout(turn, first);
    return () => {
      clearTimeout(timer);
      if (front) change(false);
    };
  }, [id, held, first, every, called]);

  // Drawn before it returns, so that a face can take the focus right after.
  const toMap = useCallback(() => {
    flushSync(() => {
      setUp(false);
      setCalled((n) => n + 1);
    });
  }, []);

  return {
    up: good && (up || held),
    changes,
    unsure,
    toMap,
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

/**
 * Decoration for a screen reader: the song is in the words beside it. Mounted anew for each cover (its
 * key), so that only one that has been up goes down: the next song's would fly off before its turn.
 */
export function Sleeve({ up, cover, img, sky }: Turns & { sky: Sky }) {
  const [seen, setSeen] = useState(up);
  if (up && !seen) setSeen(true);
  if (!cover || !img) return null;
  return (
    // Two boxes, one for each direction, so that together they make an arc.
    <div className="saver-orbit" data-seen={seen ? 'true' : undefined} aria-hidden="true">
      <div className="saver-sleeve">
        {/* A station's cover host has no business knowing who asks. */}
        <img alt="" referrerPolicy="no-referrer" fetchPriority="low" {...img} src={cover.src} />
        {sky.light === 'night' ? (
          <svg className="saver-moon" viewBox="0 0 100 100" aria-hidden="true">
            <path d={moonShade(sky.phase)} />
          </svg>
        ) : null}
      </div>
    </div>
  );
}
