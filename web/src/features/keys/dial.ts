// The dial (#346): what the tray does by itself when its keys are big and one to a row. How it looks
// and how a key grows on its way to the middle is keys.css; the browser plays that by the scroll.
import { rollSong } from './songRoll';
import { aim, glide, stationsPassing } from './turn';

/** The click of the dial under a finger, in ms. */
const TICK_MS = 10;

/** A wheel's one notch is at least this far, in px. A trackpad sends many smaller moves. */
const NOTCH = 50;
/** How far those smaller moves add up to for one station, in px. */
const TURN = 120;
/** After this long without the wheel, the next move starts afresh, in ms. */
const REST_MS = 250;

/** Its keys only: the little figures have layers of their own among them (figures/engine.ts). */
const cellsOf = (grid: HTMLElement) => [
  ...grid.querySelectorAll<HTMLElement>(':scope > .keys-cell'),
];

/**
 * The dial lies on its side on a phone on its side: all its keys stand in one row. (Not by how wide
 * its insides are: the ring of a station that tunes in reaches out of the tray for a moment.)
 */
const sideways = (grid: HTMLElement) => {
  const cells = cellsOf(grid);
  const [first] = cells;
  const last = cells.at(-1);
  return (
    !!first && !!last && last.offsetTop === first.offsetTop && last.offsetLeft > first.offsetLeft
  );
};

/** How far to scroll for this cell to stand where the first one does with no scroll at all. */
const placeOf = (cell: HTMLElement, first: HTMLElement, across: boolean) =>
  across ? cell.offsetLeft - first.offsetLeft : cell.offsetTop - first.offsetTop;

/** Which cell stands at the middle of the dial, or is the first one in sight in the small tray. */
export function cellAt(grid: HTMLElement): number {
  const cells = cellsOf(grid);
  const [first] = cells;
  if (!first) return 0;
  const across = sideways(grid);
  const at = across ? grid.scrollLeft : grid.scrollTop;
  let best = 0;
  let least = Number.POSITIVE_INFINITY;
  cells.forEach((cell, i) => {
    const far = Math.abs(placeOf(cell, first, across) - at);
    if (far < least) {
      least = far;
      best = i;
    }
  });
  return best;
}

/** Turn to a station at once, with no run-up: the page has just drawn the keys. */
export function turnTo(grid: HTMLElement, index: number): void {
  const cells = cellsOf(grid);
  const [first] = cells;
  const cell = cells[index];
  if (!first || !cell) return;
  if (sideways(grid)) grid.scrollLeft = placeOf(cell, first, true);
  else grid.scrollTop = placeOf(cell, first, false);
}

/** Turn to a station so that the eye can follow. */
function rollTo(grid: HTMLElement, index: number): void {
  const cells = cellsOf(grid);
  const [first] = cells;
  const cell = cells[index];
  if (!first || !cell) return;
  const across = sideways(grid);
  const place = placeOf(cell, first, across);
  if (Math.abs(place - (across ? grid.scrollLeft : grid.scrollTop)) < 1) return;
  // The browser would aim at the key as it leans now, and stop beside the middle. So it turns
  // without snapping, and snaps again once it is there.
  if ('onscrollend' in window) grid.style.scrollSnapType = 'none';
  grid.scrollTo({ [across ? 'left' : 'top']: place, behavior: 'smooth' });
}

/**
 * A wheel that rolls up and down turns the dial that lies on its side, a station a notch. It cannot
 * just add to the scroll, as the small tray does: the dial snaps, and would click straight back.
 */
function wheelTurns(grid: HTMLElement): (event: WheelEvent) => void {
  let to = 0;
  let rolled = 0;
  let last = Number.NEGATIVE_INFINITY;
  return (event) => {
    const { deltaX, deltaY, timeStamp } = event;
    // Upright, or rolled sideways: the browser turns it. With Ctrl it zooms the page.
    if (event.ctrlKey || !sideways(grid) || Math.abs(deltaY) <= Math.abs(deltaX)) return;
    if (timeStamp - last > REST_MS) {
      to = cellAt(grid);
      rolled = 0;
    }
    last = timeStamp;
    // Firefox may count in lines, not px: three to a notch.
    const far = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? deltaY : deltaY * 40;
    if (Math.sign(far) !== Math.sign(rolled)) rolled = 0;
    rolled += far;
    if (Math.abs(far) < NOTCH && Math.abs(rolled) < TURN) return;
    rolled = 0;
    to = Math.min(cellsOf(grid).length - 1, Math.max(0, to + Math.sign(far)));
    rollTo(grid, to);
  };
}

/** A tap this near the end of a turn (a part of the room between two) is a tap on that station. */
const LANDED = 0.1;
/** This far, in px, a finger has turned the dial and not tapped it. */
const SLOP = 8;
/** The last so many ms of a finger's way say how fast it went. */
const SPEED_MS = 80;
/** A phone's motor takes a moment to start: the click is asked for this much ahead, in ms. */
const AHEAD_MS = 15;

/** The page is zoomed in from here on: two fingers that rest on it may make it 1.01. */
const ZOOMED = 1.05;

/** A click comes this soon after its finger lifts, or not at all. */
const CLICK_AFTER_MS = 400;

const whileTurning = new WeakSet<Event>();
/**
 * Did this pointerdown come while the dial was still turning (#470)? Then it is there to stop the
 * dial, and is never a hold, however long it stays. StationKey hears of the event after the dial.
 */
export const onATurningDial = (down: Event) => whileTurning.has(down);

interface Hand {
  id: number;
  /** On the scale beside the keys: it runs through all the stations. */
  scale: boolean;
  /** Where the finger came down, and where the dial was, both along the dial. */
  down: number;
  from: number;
  turning: boolean;
  track: { t: number; at: number }[];
}

/**
 * Turns the dial under a finger, and does what a dial does as it turns: the needle flicks and an
 * Android phone clicks for each station that comes to it, the one it stops at settles in with a
 * small bounce, and a song too long for its box rolls by there.
 */
export function watchDial(grid: HTMLElement): () => void {
  const over = new AbortController();
  const options = { passive: true, signal: over.signal };
  const needle = grid.parentElement?.querySelector<HTMLElement>('.keys-needle');

  let across = sideways(grid);
  let places: number[] = [];
  const read = () => (across ? grid.scrollLeft : grid.scrollTop);
  const write = (at: number) => {
    if (across) grid.scrollLeft = at;
    else grid.scrollTop = at;
  };
  /** Where every station stands. The page may have changed since the last turn. */
  const look = () => {
    const cells = cellsOf(grid);
    const [first] = cells;
    across = sideways(grid);
    places = first ? cells.map((cell) => placeOf(cell, first, across)) : [];
  };
  look();

  let passing = stationsPassing(places, read());
  let flick: Animation | undefined;
  /** The dial stands here now, or will in a moment. */
  const pass = (at: number, way: number, byHand: boolean) => {
    if (passing(at) < 0) return;
    if (byHand) navigator.vibrate?.(TICK_MS);
    // From wherever the last flick had it: at speed they come closer together than one takes.
    const from = flick?.playState === 'running' && needle ? getComputedStyle(needle).transform : '';
    flick?.cancel();
    flick = needle?.animate?.(
      [
        { transform: from || 'rotate(0)' },
        { transform: `rotate(${way > 0 ? -15 : 15}deg)`, offset: 0.25 },
        { transform: `rotate(${way > 0 ? 6 : -6}deg)`, offset: 0.6 },
        { transform: 'rotate(0)' },
      ],
      { duration: 200, easing: 'ease-out' },
    );
  };

  let at = cellAt(grid);
  let stop = () => {};
  /** The long title at the needle stands still, until the next `rest`. */
  let stilled = true;
  const still = () => {
    stop();
    stilled = true;
  };
  /** It has come to rest. */
  const rest = () => {
    still();
    const now = cellAt(grid);
    const cell = cellsOf(grid)[now];
    if (!cell) return;
    if (now !== at) {
      cell
        .querySelector('.stkey')
        ?.animate?.([{ scale: 1 }, { scale: 1.03, offset: 0.35 }, { scale: 1 }], {
          duration: 260,
          easing: 'ease-out',
        });
    }
    at = now;
    stop = rollSong(cell);
    stilled = false;
  };

  // ---- a finger ---------------------------------------------------------------------------
  // Zoomed in with two fingers to read: then one finger moves the page about, here as everywhere,
  // and it is the browser's. keys.css keeps it from the browser the rest of the time.
  const view = window.visualViewport;
  const zoomed = () => (view?.scale ?? 1) > ZOOMED;
  const share = () => {
    grid.style.touchAction = zoomed() ? 'auto' : '';
  };
  view?.addEventListener('resize', share, options);
  share();

  let hand: Hand | null = null;
  let frame = 0;
  /** Where the turn that is on now ends. */
  let goal: number | null = null;
  /** The finger stopped a turning dial: that is no tap. */
  let caught = false;
  /** Forgets `caught` when no click came: the next one, by a key, is nobody's finger. */
  let forget: ReturnType<typeof setTimeout> | undefined;

  /** The page turns it now, or lets go of it. The browser would snap each step of it back. */
  const take = () => {
    still();
    grid.style.scrollSnapType = 'none';
  };
  const letGo = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    goal = null;
  };
  const mine = () => frame !== 0 || hand?.turning === true;

  const turnOn = (from: number, to: number, speed: number) => {
    letGo();
    take();
    goal = to;
    const { length, at: where } = glide(from, to, speed);
    // Counted from now, not from the first frame: that one would stand where the finger left it.
    const start = performance.now();
    const step = (now: number) => {
      const ms = Math.max(0, now - start);
      write(where(ms));
      pass(where(ms + AHEAD_MS), to - from, true);
      if (ms < length) {
        frame = requestAnimationFrame(step);
        return;
      }
      letGo();
      grid.style.scrollSnapType = '';
      rest();
    };
    frame = requestAnimationFrame(step);
  };

  /** Follow a finger on the scale, a little behind it, so that the stations are seen to fly by. */
  let wanted = 0;
  let followed = 0;
  const follow = () => {
    const now = performance.now();
    // Three tenths of the way for each 60th of a second, however many frames there are in one.
    const share = 1 - 0.7 ** (Math.min(50, now - followed) / (1000 / 60));
    followed = now;
    const from = read();
    const far = wanted - from;
    const to = Math.abs(far) < 1.5 ? wanted : from + far * share;
    write(to);
    pass(to, far, true);
    frame = requestAnimationFrame(follow);
  };
  const onScale = (event: PointerEvent) => {
    const box = grid.getBoundingClientRect();
    const margin = 40;
    const part = (event.clientY - box.top - margin) / Math.max(1, box.height - 2 * margin);
    wanted = Math.min(1, Math.max(0, part)) * (places.at(-1) ?? 0);
  };

  grid.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      clearTimeout(forget);
      caught = false;
      if (goal !== null) whileTurning.add(event);
      if (event.pointerType !== 'mouse' && zoomed()) return;
      look();
      const left = grid.getBoundingClientRect().left;
      const scale =
        !across && event.clientX - left < Number.parseFloat(getComputedStyle(grid).paddingLeft);
      if (!scale && event.pointerType === 'mouse') return;
      const pitch = Math.abs((places[1] ?? 0) - (places[0] ?? 0));
      if (goal !== null) {
        if (Math.abs(goal - read()) > pitch * LANDED) caught = true;
        else {
          // As good as there. StationKey takes a scroll for a swipe, and this is none.
          grid.dataset.landing = 'true';
          setTimeout(() => delete grid.dataset.landing, 60);
          write(goal);
        }
        letGo();
      }
      const y = across ? event.clientX : event.clientY;
      hand = {
        id: event.pointerId,
        scale,
        down: y,
        from: read(),
        turning: scale,
        track: [{ t: event.timeStamp, at: y }],
      };
      passing = stationsPassing(places, hand.from);
      if (!scale) return;
      grid.setPointerCapture?.(event.pointerId);
      if (needle) needle.dataset.held = 'true';
      take();
      onScale(event);
      followed = performance.now() - 1000 / 60;
      follow();
    },
    options,
  );

  grid.addEventListener(
    'pointermove',
    (event) => {
      if (!hand || event.pointerId !== hand.id) return;
      if (hand.scale) {
        onScale(event);
        return;
      }
      const y = across ? event.clientX : event.clientY;
      hand.track.push({ t: event.timeStamp, at: y });
      while (hand.track.length > 2 && event.timeStamp - (hand.track[0]?.t ?? 0) > SPEED_MS)
        hand.track.shift();
      if (!hand.turning) {
        if (Math.abs(y - hand.down) < SLOP) return;
        hand.turning = true;
        hand.down = y; // from here on, so that it does not jump by the slop
        take();
      }
      const to = Math.min(places.at(-1) ?? 0, Math.max(0, hand.from + hand.down - y));
      write(to);
      pass(to, hand.down - y, true);
    },
    options,
  );

  // The hold is done and its paper is out: what this finger does next is not the dial's.
  grid.addEventListener(
    'held',
    () => {
      if (!hand || hand.scale) return;
      hand = null;
      caught = false;
      grid.style.scrollSnapType = '';
    },
    options,
  );

  const lift = (event: PointerEvent) => {
    if (!hand || event.pointerId !== hand.id) return;
    const { scale, turning, track } = hand;
    hand = null;
    if (needle) delete needle.dataset.held;
    if (scale) letGo();
    if (!turning && !caught) {
      grid.style.scrollSnapType = '';
      return;
    }
    if (caught) {
      forget = setTimeout(() => {
        caught = false;
      }, CLICK_AFTER_MS);
    }
    const [first] = track;
    const last = track.at(-1);
    // Held still before it let go: no flick.
    const fresh = first && last && last.t > first.t && event.timeStamp - last.t < SPEED_MS;
    const speed = turning && !scale && fresh ? (first.at - last.at) / (last.t - first.t) : 0;
    const from = read();
    turnOn(from, places[aim(places, from, speed)] ?? from, speed);
  };
  grid.addEventListener('pointerup', lift, options);
  grid.addEventListener('pointercancel', lift, options);
  grid.addEventListener(
    'click',
    (event) => {
      if (!caught) return;
      caught = false;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal: over.signal },
  );

  // ---- a wheel, the Tab key, the browser ---------------------------------------------------
  const roll = wheelTurns(grid);
  grid.addEventListener(
    'wheel',
    (event) => {
      if (hand) return;
      if (frame) {
        letGo();
        grid.style.scrollSnapType = '';
      }
      still();
      roll(event);
    },
    options,
  );
  // Tab brings the next station to the needle. A tap also gives a key the focus, and moves nothing.
  grid.addEventListener(
    'focusin',
    ({ target }) => {
      if (!(target instanceof Element) || !target.matches(':focus-visible')) return;
      const to = cellsOf(grid).findIndex((cell) => cell.contains(target));
      // Once the browser has done its own scroll to the key.
      if (to >= 0 && !mine()) requestAnimationFrame(() => rollTo(grid, to));
    },
    options,
  );
  let before = read();
  const size = () => `${grid.clientWidth} ${grid.clientHeight}`;
  let shape = size();
  grid.addEventListener(
    'scroll',
    () => {
      // The browser has cut the scroll to fit a tray of another size: no hand did that (`turned`).
      if (size() !== shape) return;
      const now = read();
      if (!mine()) {
        if (places.length !== cellsOf(grid).length || across !== sideways(grid)) {
          look();
          passing = stationsPassing(places, before);
        }
        pass(now, now - before, false);
      }
      before = now;
    },
    options,
  );
  grid.addEventListener(
    'scrollend',
    () => {
      // A finger that caught the dial holds it where it is: snapping again would move it from under
      // the finger. It comes to rest on a station when the finger lifts.
      if (mine() || (hand && caught) || size() !== shape) return;
      grid.style.scrollSnapType = '';
      if (cellAt(grid) !== at || stilled) rest();
    },
    options,
  );

  // The phone was turned, or the window made another size: the same station stays at the needle.
  const turned =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(() => {
          if (size() === shape) return;
          shape = size();
          if (mine()) return;
          look();
          turnTo(grid, at);
          passing = stationsPassing(places, read());
          before = read();
        });
  turned?.observe(grid);

  // Another song on the station at the needle, or other fonts: does it fit?
  const again = () => {
    if (!mine()) rest();
  };
  const songs =
    typeof MutationObserver === 'undefined'
      ? undefined
      : new MutationObserver((changes) => {
          const cell = cellsOf(grid)[at];
          if (changes.some(({ target }) => target === grid || cell?.contains(target))) again();
        });
  songs?.observe(grid, { characterData: true, childList: true, subtree: true });
  void document.fonts?.ready.then(() => over.signal.aborted || again());
  again();

  return () => {
    over.abort();
    clearTimeout(forget);
    songs?.disconnect();
    turned?.disconnect();
    letGo();
    still();
    flick?.cancel();
    grid.style.scrollSnapType = '';
    grid.style.touchAction = '';
  };
}
