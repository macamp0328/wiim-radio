// The cover of the song you hear, as large as the map and in its place. The song makes the change, not a
// clock: a new one brings its cover up, which stays a little over a minute, and the map has the rest. So
// when this screen moves, the music did. A song without a cover, and a station being tuned to, has only the map.
//
// The way it comes is the sky's (sky.ts): the faces go out from east to west, and the cover comes down from
// where the listener's sun or moon really stands, round as they are, and lands as a sleeve. It goes back
// there, and the faces wake from the east. screensaver.css says how.
import {
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { usePicture } from '../../theme';
import { SMALLEST } from '../player/picture';
import { type Cover, missed } from '../strip/cover';
import { moonIsOut, moonShade, type Sky } from './sky';

/** The map has this long when the screen opens and after a change of station: somebody may want a face. */
export const FIRST_MS = 10_000;
/** The next song of the same station: time for the last cover to go. */
export const NEXT_MS = 2_500;
/** How long a cover stays. */
export const UP_MS = 75_000;
/** In a long song it comes again, after this much map. */
export const AGAIN_MS = 225_000;
/** The cover coming up, from the first face going out until it lies still (screensaver.css has the same times). */
export const RISE_MS = 3_000;
/** The cover going down, until the last face is back. */
export const SET_MS = 2_200;
/** Of that, how long a press may still have been meant for the cover. */
const AIMED_MS = 1_000;
/** With nothing that moves the other is there at once: the time it takes to see that. */
const STILL_MS = 400;
/** The cover on its way back into the sky (`saver-set`). */
export const GO_MS = 1_100;

export interface Turns {
  /** The cover is in front, and the map is away. */
  up: boolean;
  /** While they change: a press that began in here was aimed at what was there before. By `Date.now()`. */
  unsure: { readonly current: { from: number; until: number } };
  /** The map comes back at once: somebody reaches for the faces with the keyboard. */
  toMap: () => void;
  cover: Cover | null;
  /** The cover that is on its way out. It may be the last song's. */
  leaving: Cover | null;
  /** For the cover's <img>, or null when it cannot be had. */
  img: ReturnType<typeof usePicture>['img'] | null;
}

/** Somebody is among the faces with the keyboard: the map stays where it is. */
const choosing = () => document.querySelector('.saver [data-face]:focus-visible') !== null;

/** The bench: the cover up for good from the moment it can be painted, or the turns at another pace. */
export interface Pace {
  held?: boolean;
  first?: number;
  stays?: number;
  again?: number;
}

/** Whose turn it is. `station` is the one on air, with a cover or without, or null. */
export function useTurns(
  cover: Cover | null,
  station: number | null,
  { held = false, first = FIRST_MS, stays = UP_MS, again = AGAIN_MS }: Pace = {},
  still = false,
): Turns {
  const { ready, failed, img } = usePicture(cover?.src ?? null);
  // A feed may send a dot or a thumbnail, which this large would be a smear.
  const [small, setSmall] = useState<string | null>(null);
  /** The cover that is up. It may be the last song's for the moment in which the song changes. */
  const [front, setFront] = useState<Cover | null>(null);
  const [, retry] = useState(0);
  const [called, setCalled] = useState(0);
  const [leaving, setLeaving] = useState<Cover | null>(null);
  const lastCalled = useRef(0);
  /** When the station came on, or this screen opened. */
  const since = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `station` is why it starts again
  useEffect(() => {
    since.current = Date.now();
  }, [station]);
  const unsure = useRef({ from: 0, until: 0 });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a cover is known by its id
  useEffect(() => {
    if (!cover || !failed) return;
    missed(cover);
    retry((n) => n + 1); // a larger copy that is not there: the feed's own is asked for instead
  }, [cover?.id, failed]);

  const good = cover !== null && ready && small !== cover.src;
  const id = good ? cover.id : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a cover is known by its id
  useEffect(() => {
    if (id === null || cover === null || held) return;
    let isUp = false;
    const change = (to: boolean) => {
      isUp = to;
      const from = Date.now();
      unsure.current = { from, until: from + (still ? STILL_MS : to ? RISE_MS : AIMED_MS) };
      setFront(to ? cover : null);
      setLeaving(to ? null : cover);
    };
    const turn = () => {
      if (isUp) {
        change(false);
        timer = setTimeout(turn, again);
      } else if (choosing()) {
        timer = setTimeout(turn, FIRST_MS);
      } else {
        change(true);
        timer = setTimeout(turn, stays);
      }
    };
    const wait =
      called !== lastCalled.current ? again : Math.max(NEXT_MS, since.current + first - Date.now());
    lastCalled.current = called;
    let timer = setTimeout(turn, wait);
    return () => {
      clearTimeout(timer);
      if (isUp) change(false);
    };
  }, [id, held, first, stays, again, called, still]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), SET_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  // Drawn before it returns, so that a face can take the focus right after.
  const toMap = useCallback(() => {
    flushSync(() => {
      setFront(null);
      setLeaving(front);
      setCalled((n) => n + 1);
    });
  }, [front]);

  return {
    up: good && (held || front?.id === id),
    unsure,
    toMap,
    cover,
    leaving: front && front.id !== id ? front : leaving,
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

type Way = 'waiting' | 'up' | 'down';

type Looks = Record<'translate' | 'rotate' | 'scale' | 'opacity' | 'borderRadius', string>;

/**
 * A cover that is sent back while it still rises turns round where it is. (The way down begins at a cover
 * that lies still, so it stood there at its full size in one frame.) The sooner it turns, the less way it has.
 */
function useTurnRound(orbit: RefObject<HTMLElement | null>, way: Way): void {
  const drawn = useRef(way);
  const caught = useRef<{ arc: string; looks: Looks; shade: string } | null>(null);
  const el = orbit.current;
  const sleeve = el?.firstElementChild;
  // Read as the change is drawn: once it is on the page, the way up is gone.
  if (drawn.current === 'up' && way === 'down' && el && sleeve) {
    const moon = sleeve.querySelector('.saver-moon');
    const rises = sleeve.getAnimations?.().some((a) => a.playState === 'running');
    const { translate, rotate, scale, opacity, borderRadius } = getComputedStyle(sleeve);
    caught.current = rises
      ? {
          arc: getComputedStyle(el).translate,
          looks: { translate, rotate, scale, opacity, borderRadius },
          shade: moon ? getComputedStyle(moon).opacity : '0',
        }
      : null;
  }
  useLayoutEffect(() => {
    drawn.current = way;
    const from = caught.current;
    caught.current = null;
    const [box, cover] = [orbit.current, orbit.current?.firstElementChild];
    if (!from || !box || !cover) return;
    const duration = GO_MS * Math.min(1, Math.max(0.2, Number(from.looks.scale)));
    const timing = { duration, easing: 'ease-in' };
    const flights = [
      box.animate([{ translate: from.arc }, { translate: 'var(--saver-dx) 0' }], timing),
      cover.animate(
        [
          from.looks,
          { opacity: from.looks.opacity, offset: 0.85 },
          {
            translate: '-50% calc(-50% + var(--saver-dy))',
            rotate: 'calc(var(--sky-x, 1) * 24deg)',
            scale: '0.16',
            opacity: 0,
            borderRadius: '50%',
          },
        ],
        timing,
      ),
    ];
    // It goes back to the moon it still was.
    const moon = cover.querySelector('.saver-moon');
    if (moon) flights.push(moon.animate({ opacity: [from.shade, from.shade] }, timing));
    box.dataset.turned = 'true'; // its own way down stays out of it
    return () => {
      for (const flight of flights) flight.cancel();
      delete box.dataset.turned;
    };
  }, [way, orbit]);
}

function Sleeve({ cover, img, way, sky }: { cover: Cover; img: Turns['img']; way: Way; sky: Sky }) {
  const orbit = useRef<HTMLDivElement>(null);
  useTurnRound(orbit, way);
  // As the sky was when it set out: a moon that rises later is no shadow on a cover that hangs there.
  const set = useRef({ way, moon: moonIsOut(sky) });
  if (set.current.way !== way) set.current = { way, moon: set.current.moon };
  if (way === 'waiting') set.current.moon = moonIsOut(sky);
  return (
    // Two boxes, one for each direction, so that together they make an arc.
    <div ref={orbit} className="saver-orbit" data-way={way}>
      <div className="saver-sleeve">
        {/* A station's cover host has no business knowing who asks. */}
        <img alt="" referrerPolicy="no-referrer" fetchPriority="low" {...img} src={cover.src} />
        {set.current.moon ? (
          <svg className="saver-moon" viewBox="0 0 100 100" aria-hidden="true">
            <path d={moonShade(sky.phase)} />
          </svg>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The song's cover, and the last one for as long as it takes to go. Decoration for a screen reader: the song
 * is in the words beside it.
 */
export function Sleeves({ up, cover, leaving, img, sky }: Turns & { sky: Sky }) {
  const shown = cover && img ? cover : null;
  const old = leaving && leaving.id !== shown?.id ? leaving : null;
  const way: Way = up ? 'up' : leaving && leaving.id === shown?.id ? 'down' : 'waiting';
  const sleeves: [Cover | null, Way][] = [
    [old, 'down'],
    [shown, way],
  ];
  return (
    <div className="saver-sleeves" aria-hidden="true">
      {sleeves.map(([one, its]) =>
        one ? (
          <Sleeve key={one.id} cover={one} img={one === shown ? img : null} way={its} sky={sky} />
        ) : null,
      )}
    </div>
  );
}
