// The sleeve behind the radio (#239): the record you are hearing stands behind the strip with only its
// edge showing. Pull it out, or tap it, and there it is, large. Drawn in
// docs/design/drawings/239-album-sleeves, option B. How it looks and how fast it moves: sleeve.css.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { isSong, type StationRow, safeHref, sounds } from '../../api';
import { usePicture, useReducedMotion } from '../../theme';
import { SMALLEST } from '../player/picture';
import './sleeve.css';

/** How it feels under a finger. Distances in px, speed in px per ms, `out` from 0 (at rest) to 1. */
const FEEL = {
  /** It comes this far to meet a finger that only presses. */
  give: 6,
  /** Moved less than this, a touch is a tap. */
  slop: 6,
  /** Let go further out than this and it comes all the way; short of it, it falls back. */
  comes: 0.35,
  /** Pushed in from fully out past this, it drops. */
  drops: 0.85,
  /** A flick this fast goes the way it was thrown. */
  flick: 0.45,
  /** How much it still gives past either end. */
  strain: 0.25,
};
/** The time a sleeve has to go down before the next comes up (--sleeve-down in sleeve.css). */
export const DOWN_MS = 260;

export interface SleeveSong {
  id: string;
  src: string;
  /** What the button is called. */
  name: string;
}

/** The sleeve of the song you hear. None for a programme, a break, or a station that does not sound. */
export function sleeveOf(row: StationRow | null): SleeveSong | null {
  const src = row && sounds(row) && isSong(row) ? safeHref(row.art) : null;
  if (!row || !src) return null;
  const song = row.artist ? `${row.title} by ${row.artist}` : `${row.title}`;
  return { id: `${row.slot} ${song} ${src}`, src, name: `Album sleeve: ${song}` };
}

/** One sleeve. It stays out of sight behind the strip until its picture can be painted. */
function Card({
  song,
  standing,
  onReady,
}: {
  song: SleeveSong;
  standing: boolean;
  onReady: (id: string) => void;
}) {
  const { ready, img } = usePicture(song.src);
  // A feed may send a dot or a thumbnail, which this size would blow up into a smear.
  const [small, setSmall] = useState(false);
  const good = ready && !small;
  useEffect(() => {
    if (good) onReady(song.id);
  }, [good, song.id, onReady]);
  return (
    <div className="sleeve-card" data-standing={standing && good ? 'true' : undefined}>
      <img
        alt=""
        // A station's cover host has no business knowing who asks.
        referrerPolicy="no-referrer"
        fetchPriority="low"
        {...img}
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          setSmall(Math.min(naturalWidth, naturalHeight) < SMALLEST);
          void img.onLoad(event);
        }}
        src={song.src}
      />
    </div>
  );
}

/** Which sleeve stands there: the old one goes down before the next, once loaded, comes up. */
function useStanding(want: SleeveSong | null, still: boolean, onGone: () => void) {
  const [card, setCard] = useState<SleeveSong | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  const leaving = card !== null && card.id !== want?.id;
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(
      () => {
        gone.current();
        setCard(null);
        setReady((id) => (id === card?.id ? null : id));
      },
      still ? 0 : DOWN_MS,
    );
    return () => clearTimeout(timer);
  }, [leaving, card, still]);
  useEffect(() => {
    if (!card && want && ready === want.id) setCard(want);
  }, [card, want, ready]);
  const drawn = [card, card?.id === want?.id ? null : want].filter((s) => s !== null);
  return { drawn, card, leaving, setReady };
}

/** Pulled out, or not; and what puts it back that is not a touch of the sleeve itself. */
function useOut(id: string | null, hit: RefObject<HTMLButtonElement | null>) {
  // Kept with its song, so the next sleeve only ever comes up to its edge.
  const [upId, setUpId] = useState<string | null>(null);
  const [guard, setGuard] = useState(false);
  const up = id !== null && upId === id;
  // Forgotten when that sleeve goes, or the same song coming back would come back fully out.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is the change of id that clears it
  useEffect(() => () => setUpId(null), [id]);
  useEffect(() => {
    if (!up) return;
    const drop = () => setUpId(null);
    const onDown = (event: Event) => {
      if (hit.current?.contains(event.target as Node)) return;
      drop();
      // The keys under it stay out of reach until this touch is over, click and all: a touch
      // "anywhere" must not tune another station.
      setGuard(true);
      const over = () => {
        window.removeEventListener('pointerup', over);
        window.removeEventListener('pointercancel', over);
        setTimeout(() => setGuard(false), 60);
      };
      window.addEventListener('pointerup', over);
      window.addEventListener('pointercancel', over);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      drop();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('hashchange', drop);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', drop);
    };
  }, [up, hit]);
  return { up, guarded: up || guard, setUp: (out: boolean) => setUpId(out ? id : null) };
}

interface Pull {
  pointer: number;
  from: 0 | 1;
  y: number;
  /** Which way is out: -1 up, 1 down (--way). */
  way: number;
  /** px from rest to fully out. */
  travel: number;
  moved: boolean;
  out: number;
  lastY: number;
  lastAt: number;
  speed: number;
}

export function Sleeve({ row }: { row: StationRow | null }) {
  const still = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const pull = useRef<Pull | null>(null);
  const dragged = useRef(false);
  const want = sleeveOf(row);
  const { drawn, card, leaving, setReady } = useStanding(want, still, () => {
    // Its button goes with it, so a keyboard on it goes on to the strip and not back to the top.
    if (document.activeElement !== hit.current) return;
    const strip = root.current?.nextElementSibling;
    strip?.querySelector<HTMLElement>('.strip-open')?.focus({ preventScroll: true });
  });
  const { up, guarded, setUp } = useOut(leaving ? null : (card?.id ?? null), hit);

  const place = (held: 'press' | 'pull' | null, out = 0) => {
    const el = root.current;
    if (!el) return;
    if (held) {
      el.dataset.held = held;
      el.style.setProperty('--out', String(out));
    } else {
      delete el.dataset.held;
      el.style.removeProperty('--out');
    }
  };

  // The song changed under a finger: the sleeve is let go.
  useEffect(() => {
    if (!leaving) return;
    pull.current = null;
    if (!root.current) return;
    delete root.current.dataset.held;
    root.current.style.removeProperty('--out');
  }, [leaving]);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    const sleeve = root.current?.querySelector<HTMLElement>('.sleeve-card[data-standing]');
    if (!root.current || !sleeve || !event.isPrimary || event.button > 0) return;
    const css = getComputedStyle(root.current);
    const px = (name: string) => Number.parseFloat(css.getPropertyValue(name)) || 0;
    const from = up ? 1 : 0;
    pull.current = {
      pointer: event.pointerId,
      from,
      y: event.clientY,
      way: px('--way') || -1,
      // On the screen, as the finger's own way is: with the bigger keys the strip is drawn larger.
      travel: Math.max(1, (sleeve.offsetHeight - px('--peek') - px('--tuck')) * (px('--up') || 1)),
      moved: false,
      out: from,
      lastY: event.clientY,
      lastAt: event.timeStamp,
      speed: 0,
    };
    dragged.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const give = FEEL.give / pull.current.travel;
    if (!still) place('press', from ? 1 - give : give);
  };

  const onPointerMove = (event: PointerEvent) => {
    const p = pull.current;
    if (!p || event.pointerId !== p.pointer) return;
    const far = p.way * (event.clientY - p.y);
    if (Math.abs(far) > FEEL.slop) p.moved = true;
    const dt = event.timeStamp - p.lastAt;
    if (dt > 0) {
      p.speed = (p.way * (event.clientY - p.lastY)) / dt;
      p.lastY = event.clientY;
      p.lastAt = event.timeStamp;
    }
    if (!p.moved) return;
    p.out = p.from + (far + (p.from ? -FEEL.give : FEEL.give)) / p.travel;
    const past = p.out > 1 ? p.out - 1 : Math.min(0, p.out);
    if (!still) place('pull', p.out - past * (1 - FEEL.strain));
  };

  const onPointerUp = (event: PointerEvent) => {
    const p = pull.current;
    if (!p || event.pointerId !== p.pointer) return;
    pull.current = null;
    place(null);
    if (!p.moved) return; // a tap: the click says so
    dragged.current = true;
    setTimeout(() => {
      dragged.current = false;
    }, 0);
    // A finger that stopped before it let go did not throw it.
    const speed = event.timeStamp - p.lastAt > 80 ? 0 : p.speed;
    if (Math.abs(speed) > FEEL.flick) setUp(speed > 0);
    else setUp(p.out > (p.from ? FEEL.drops : FEEL.comes));
  };

  if (!drawn.length) return null;
  return (
    <div
      ref={root}
      className="sleeve"
      data-up={up ? 'true' : undefined}
      data-guard={guarded ? 'true' : undefined}
    >
      <div className="sleeve-window" aria-hidden="true">
        {drawn.map((song) => (
          <Card
            key={song.id}
            song={song}
            standing={!leaving && song.id === card?.id}
            onReady={setReady}
          />
        ))}
      </div>
      {card ? (
        <button
          ref={hit}
          type="button"
          className="sleeve-hit"
          aria-label={card.name}
          aria-expanded={up}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            pull.current = null;
            place(null);
          }}
          onClick={() => {
            if (!dragged.current) setUp(!up);
          }}
        />
      ) : null}
    </div>
  );
}
