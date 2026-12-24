// The cover of the song you hear (#239), and which side of the box in the strip is in front.
import { useEffect, useState } from 'react';
import { isSong, type StationRow, safeHref, sounds } from '../../api';

/** One turn of the box (--box-turn in cover.css). */
export const TURN_MS = 620;
/** How long the last song's cover may stay in front while the next one loads. */
export const LATE_MS = 1500;

/** Larger copies that turned out not to be there: the feed's own address is used instead. */
const missing = new Set<string>();

export interface Cover {
  kind: 'cover';
  id: string;
  slot: string;
  src: string;
  /** `src` is the larger copy, which may not be there. */
  larger: boolean;
  /** The song, for the names of the buttons. */
  song: string;
}

export interface Mark {
  kind: 'logo';
  id: string;
  slot: string;
  name: string;
  logo: string | undefined;
}

export type Side = Cover | Mark;

/** None for a programme, a break, or a station that does not sound. */
export function coverOf(row: StationRow | null): Cover | null {
  const given = row && sounds(row) && isSong(row) ? safeHref(row.art) : null;
  if (!row || !given) return null;
  const big = safeHref(row.art_large);
  const larger = big !== null && !missing.has(big);
  const src = larger ? big : given;
  const song = row.artist ? `${row.title} by ${row.artist}` : `${row.title}`;
  return {
    kind: 'cover',
    id: `cover ${row.slot} ${song} ${src}`,
    slot: `${row.slot}`,
    src,
    larger,
    song,
  };
}

/** A cover's picture could not be had. If it was a larger copy, `coverOf` gives the feed's from now on. */
export function missed(cover: Cover): void {
  if (cover.larger) missing.add(cover.src);
}

function markOf(row: StationRow | null): Mark | null {
  if (!row) return null;
  const { slot, name, logo } = row;
  return { kind: 'logo', id: `logo ${slot} ${logo ?? ''}`, slot: `${slot}`, name, logo };
}

export interface Box {
  /** In front, or on its way out while `next` turns in. */
  front: Side | null;
  next: Side | null;
  /** A cover whose picture is still coming: on the page, out of sight. */
  waiting: Cover | null;
  /** Where it is going: the newest answer, whatever it is doing now. */
  goal: Side | null;
  /** A cover's picture can be painted, or never will be. */
  saw: (id: string, good: boolean) => void;
}

/**
 * Turns to a side only when it can be painted, one turn at a time, and always to the newest: what came
 * and went during a turn is never shown. `off` is the taped-up cover: while it hangs the box is empty,
 * so the next cover takes its place without a turn, and a logo waits until it is back.
 */
export function useBox(
  row: StationRow | null,
  cover: Cover | null,
  { off, still }: { off: boolean; still: boolean },
): Box {
  const logo = markOf(row);
  const [shown, setShown] = useState<Side | null>(null);
  const [next, setNext] = useState<Side | null>(null);
  const [seen, setSeen] = useState<{ id: string; good: boolean } | null>(null);
  const [late, setLate] = useState<string | null>(null);

  const coverId = cover?.id ?? null;
  const known = seen?.id === coverId ? seen : null;
  const front = logo ? (shown ?? logo) : null;
  let goal: Side | null = logo;
  if (logo && cover) {
    if (known?.good || front?.id === coverId || next?.id === coverId) goal = cover;
    // The next song of the same station: straight from cover to cover, unless that takes too long.
    else if (!known && front?.kind === 'cover' && front.slot === cover.slot && late !== coverId)
      goal = front;
  }

  // Asked for again if the same song comes back later: its picture has left the page meanwhile.
  useEffect(() => {
    if (!coverId) return;
    const timer = setTimeout(() => setLate(coverId), LATE_MS);
    return () => {
      clearTimeout(timer);
      setSeen(null);
      setLate(null);
    };
  }, [coverId]);

  const goalId = goal?.id ?? null;
  const frontId = front?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a side is known by its id; the objects are new with every answer
  useEffect(() => {
    if (!goal) {
      setShown(null);
      setNext(null);
      return;
    }
    if (next) return;
    if (goalId === frontId) {
      // Kept from the first on, or another station's logo would be in front before it could turn.
      if (!shown) setShown(goal);
      return;
    }
    if (off ? goal.kind === 'cover' : still) setShown(goal);
    else if (!off) setNext(goal);
  }, [goalId, frontId, next, off, still]);

  useEffect(() => {
    if (!next) return;
    const timer = setTimeout(() => {
      setShown(next);
      setNext(null);
    }, TURN_MS);
    return () => clearTimeout(timer);
  }, [next]);

  const here = coverId === frontId || coverId === next?.id;
  return {
    front,
    next: front && next,
    waiting: cover && !here && known?.good !== false ? cover : null,
    goal,
    saw: (id, good) => setSeen({ id, good }),
  };
}
