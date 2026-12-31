// What the creature does to the letter: up on its edge, down on to the polite words with a pen, through
// them, the true ones in red, and back to the edge, pleased. About five seconds, once. It is one of the
// little figures (features/figures), with their strokes and their moves; the stage it is on goes with the
// paper, so whatever moves the letter takes it along. A chunk of its own, fetched while the paper rises.
import '../figures/figures.css';
import { Actor, DUCK_MS } from '../figures/actor';
import type { Pose } from '../figures/draw';
import { DEEP, type Ledge, type Platform, type Point, type World } from '../figures/world';

/** The stroke goes through the words in this time, and the creature with it (`--dur-stroke`). */
export const STROKE_MS = 700;
/** One word of the correction. */
const WORD_MS = 115;
/** From the edge to the words, and back. */
const LEAP_MS = 460;
/** It sits there for this long, and then it has gone. */
const STAYS_MS = 9000;
/** Its hair would be in the key above at more. */
const SIZE = 0.9;

export interface Paper {
  /** Over the paper and as large as it. */
  stage: HTMLElement;
  /** The words it crosses out: `data-crossed` draws the stroke. */
  wrong: HTMLElement;
  /** The words it writes, one by one: `data-on` shows one. */
  right: HTMLElement[];
}

/** For the bench: held in the middle of the act. */
export type Held = 'correcting';

export interface Act {
  /** The words are to be read, or the letter goes another way: it is over at once, and it ducks. */
  over(): void;
  /** Gone from the page. */
  remove(): void;
}

export interface ActOptions {
  /** Reduce motion: it stands there with its pen, and the words are written already. */
  still: boolean;
  held?: Held;
  /** The words are as they should be. */
  onWritten(): void;
}

/** The pen, in its right hand, for the poses it holds one in. */
const PENS: Partial<Record<Pose, string>> = {
  star: 'M27 11L34 2',
  stand: 'M21 24L33 30',
  crouch: 'M24 22L35 30',
  walk1: 'M20 22L33 29',
  walk2: 'M19 25L32 30',
  awe: 'M19 26L32 31',
};

class Writer extends Actor {
  private pen: SVGGElement | null = null;

  take(): void {
    const svg = this.el.querySelector('svg');
    svg?.insertAdjacentHTML(
      'beforeend',
      '<g><path class="fig-edge"/><path class="fig-ink welcome-pen"/></g>',
    );
    this.pen = (svg?.lastElementChild as SVGGElement | null) ?? null;
    this.pose(this.now);
  }

  putAwayPen(): void {
    this.pen?.remove();
    this.pen = null;
  }

  override pose(name: Pose): void {
    super.pose(name);
    // `pose` is called while Actor is being made, before this has a pen of its own.
    const pen = this.pen;
    if (!pen) return;
    for (const line of pen.children) line.setAttribute('d', PENS[name] ?? '');
  }
}

export function perform(paper: Paper, { still, held, onWritten }: ActOptions): Act {
  const { stage, wrong, right } = paper;
  const level = (id: string, look: () => Ledge | null): Platform => ({
    id,
    kind: 'strip',
    look,
    lies: look,
    seat: look,
  });
  const edge = level('edge', () => {
    const r = stage.getBoundingClientRect();
    return { x1: r.left + 22, x2: r.right - 22, y: r.top + DEEP };
  });
  /** Along the foot of some words. */
  const under = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x1: r.left - 9, x2: r.right - 4, y: r.bottom };
  };
  const line = level('line', () => under(wrong));
  const world: World = {
    platforms: () => [edge, line],
    host: () => stage,
    live: () => true,
    playing: () => null,
    still,
  };
  const one = new Writer(world, edge, { size: SIZE, at: still ? 0.94 : 0.8, tuft: 2 });
  one.graceful = true;
  one.face(-1);

  let ended = false;
  let gone: ReturnType<typeof setTimeout> | undefined;
  const written = () => {
    if (ended) return;
    ended = true;
    onWritten();
  };
  const remove = () => {
    clearTimeout(gone);
    one.remove();
  };
  const duck = () => {
    if (gone !== undefined) return;
    if (still) return remove();
    one.duck();
    gone = setTimeout(remove, DUCK_MS);
  };
  const over = () => {
    written();
    duck();
  };

  if (still) {
    one.take();
    written();
    return { over: written, remove };
  }

  if (held === 'correcting') {
    one.take();
    wrong.dataset.crossed = '';
    for (const word of right.slice(0, 2)) word.dataset.on = '';
    const at = level('word', () => under(right[1] ?? wrong));
    one.plat = at;
    one.t = 0.7;
    one.face(1);
    one.pose('walk1');
    one.stick();
    return { over, remove };
  }

  /** One jump to a place on another level, and it stands there. */
  const leap = async (to: Platform, t: number) => {
    const [from, there] = [one.spot(), one.spot(to, t)];
    if (!from || !there) return;
    one.face(there.x - from.x);
    one.pose('crouch');
    await one.wait(130);
    one.pose('star');
    const top = Math.min(from.y, there.y) - 28;
    await one.glide(there, LEAP_MS, { via: { x: 0, y: top }, onto: to.look() });
    one.plat = to;
    one.t = t;
    // At once, and not when it has landed: the letter may have moved under it meanwhile.
    one.settle();
    await one.land();
  };
  /** Along the words, foot by foot, in the time the ink takes. */
  const along = async (to: Point, ms: number) => {
    const there = one.glide(to, ms);
    for (let t = 0; t + 100 < ms; t += 100) {
      one.pose(one.now === 'walk1' ? 'walk2' : 'walk1');
      await one.wait(100);
    }
    await there;
  };

  void (async () => {
    one.popUp();
    await one.wait(one.arrival + 180);
    one.blink();
    await one.wait(260);

    one.take();
    await leap(line, 0);
    one.face(1);
    await one.wait(90);
    wrong.dataset.crossed = '';
    const end = one.spot(line, 1);
    if (end) await along(end, STROKE_MS);
    one.t = 1;
    one.settle();

    for (const word of right) {
      const { x1, x2, y } = under(word);
      const to = { x: (x1 + x2) / 2 + 6, y };
      const { here } = one;
      const far = Math.hypot(to.x - here.x, to.y - here.y);
      one.face(to.x - here.x);
      one.pose(one.now === 'walk1' ? 'walk2' : 'walk1');
      const high = Math.min(here.y, to.y) - 6;
      // The next word is a step, and the start of the next line a jump.
      const ms = far > 120 ? 260 : WORD_MS;
      await one.glide(to, ms, { via: { x: 0, y: high }, onto: { x1, x2, y } });
      one.plat = level('word', () => under(word));
      one.t = 0.7;
      one.settle();
      one.face(1);
      word.dataset.on = '';
      await one.wait(WORD_MS / 3);
    }

    one.pose('awe');
    one.face(-1);
    await one.wait(420);
    one.putAwayPen();
    await leap(edge, 0.8);
    one.sit();
    written();

    await one.wait(STAYS_MS * 0.4);
    one.blink();
    await one.wait(STAYS_MS * 0.6);
    duck();
  })();

  return { over, remove };
}
