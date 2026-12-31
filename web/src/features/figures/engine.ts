// When one of them comes (#277), and what it does about the deck under it. One at a time, for some
// seconds, and then nobody for minutes: they are to be come upon, not to be there (Miles, 28 Dec 2026:
// "special and rare"). A layer over the page and one among the station keys, which is only in the page
// while somebody stands there, and scrolls with them: whoever is out rides along (Miles, 26 Dec 2026).
import { type Actor, DUCK_MS } from './actor';
import { choose, enter, nearest, perform, VISIT_MS, type Visit } from './cast';
import { askedToday, due, NEXT_MS, noteAsked, noteDue, played } from './memory';
import { type Layer, LIVE, platforms, type World } from './world';

/** Nobody comes before the page has been up this long, and it is a new wait each time. */
export const FIRST_MS = [60_000, 150_000] as const;
export { NEXT_MS };

/** No place for anybody just now: look again after this long. */
const NO_PLACE_MS = 20_000;
/** How long the deck must be still before one comes, or comes back. */
const SETTLE_MS = 700;
/** The keys have come to rest when they have not scrolled for this long. */
const ROLLED_MS = 160;
/** Scrolled this far at once, up go its arms. */
const WHEE = 24;
/**
 * A finger on a key for this long is slower than most taps, and the paper of its last songs is on its
 * way out (last10/slip.ts), in front of whoever stands there.
 */
const PAPER_MS = 180;
/** And for this long it is a hold for sure, not a tap or the start of a scroll. */
const HELD_MS = 260;
/** How long a tap goes on moving things: the key, and the sliver of paper it shows. */
const TAPPED_MS = 700;

/** A cover taped over the page, or "Try again". */
const IN_THE_WAY = '.taped, .player-gone';
/** The paper of Last 10 out of its key, or in flight. */
const PAPER = '.slip-layer:not([hidden])';

const within = ([least, most]: readonly [number, number]) => least + Math.random() * (most - least);

export interface StageOptions {
  /** Reduce motion: they stand and sit, and nothing moves. */
  still: boolean;
}

export function stage(front: HTMLElement, { still }: StageOptions): () => void {
  // In the list of keys, so that the browser itself moves it with the keys.
  const tray = document.createElement('li');
  tray.className = 'figures figures-tray';
  tray.setAttribute('aria-hidden', 'true');
  const layers: Record<Layer, HTMLElement> = { front, tray };
  const grid = () => document.querySelector<HTMLElement>('.keys-grid');
  const strip = () => document.querySelector('.shell-strip .strip');

  /** The one that is here, or was until the deck changed under it. */
  let visit: Visit | null = null;
  let until = 0;
  let who: Actor | null = null;
  /** The station it asks about. */
  let asked: string | null = null;
  let comeBack: ReturnType<typeof setTimeout> | undefined;
  /** Ducking before it is taken off. */
  let leaving: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  /** Under a finger for longer than a tap: the paper comes. */
  let held = false;
  let lifted = 0;
  let sizes = '';
  let heard: string | null = null;
  let hidden = false;

  // Kept, but never a crowd at the door: a time that went by while the page was closed counts for nothing.
  const kept = due();
  let hello = kept === 0;
  let dueAt = hello
    ? 0
    : Math.min(Math.max(kept ?? 0, Date.now() + within(FIRST_MS)), Date.now() + NEXT_MS[1]);

  const world: World = {
    platforms,
    host: (layer) => layers[layer],
    live: () => document.querySelector(LIVE) !== null,
    playing: () => {
      const key =
        document.querySelector<HTMLElement>('.stkey[data-tuning="true"]') ??
        document.querySelector<HTMLElement>('.stkey[data-playing="true"]');
      return key ? idOf(key) : null;
    },
    still,
  };

  const shape = () =>
    [grid(), strip(), document.querySelector('.shell-deck')]
      .map((el) => el && `${el.clientWidth}x${el.clientHeight}`)
      .join();

  /** The deck is not as it was when it came: it has to be put on it anew. */
  const changed = () => {
    if (shape() !== sizes) {
      sizes = shape();
      return true;
    }
    // Another list of keys: its layer went with the old one.
    return who !== null && !tray.isConnected;
  };

  const inTheWay = () =>
    held ||
    document.querySelector(IN_THE_WAY) !== null ||
    // The sliver that a tap brings out is no paper to run from.
    (!pressed && Date.now() - lifted > TAPPED_MS && document.querySelector(PAPER) !== null);

  /** One has come in some other way since this looked (memory.ts, `noteVisit`): the next waits for that. */
  const beenElsewhere = () => {
    const next = due() ?? 0;
    if (next <= Date.now()) return false;
    dueAt = Math.min(next, Date.now() + NEXT_MS[1]);
    return true;
  };

  // ---- one visit ----

  const night = {
    asking: () => {
      const key = asked && grid()?.querySelector<HTMLElement>(`[data-station="${asked.slice(1)}"]`);
      return !!key && key.dataset.playing !== 'true' && key.dataset.tuning !== 'true';
    },
  };

  /** A tap on one with headphones. */
  const poked = () => {
    if (!who) return;
    navigator.vibrate?.(12);
    // Under "reduce motion" it only changes its pose.
    if (still) return who.pose(who.now === 'wave' ? resting() : 'wave');
    const one = who;
    hold();
    void (async () => {
      await one.wait(one.arrival);
      await one.hop(22);
      one.pose('wave');
      await one.wait(900);
      carryOn();
    })();
  };

  const resting = () => (visit?.act === 'ask' ? 'point' : visit?.act === 'sit' ? 'sit' : 'stand');

  const arrive = () => {
    // Once a day at most, about a station this device has never played.
    const key = askedToday() ? null : unheard();
    visit = choose(world, key && idOf(key), hello);
    if (!visit) {
      dueAt = Date.now() + NO_PLACE_MS;
      return;
    }
    hello = false;
    asked = visit.act === 'ask' ? visit.plat.id : null;
    if (asked) noteAsked();
    until = Date.now() + VISIT_MS;
    // From now on, whatever becomes of it: closing the page in the middle brings no other one sooner.
    dueAt = Date.now() + VISIT_MS + within(NEXT_MS);
    noteDue(dueAt);
    heard = world.playing();
    build();
  };

  /** On its ledge, or on the same one again after the deck has changed. */
  const build = () => {
    clearTimeout(comeBack);
    comeBack = undefined;
    takeOff();
    sizes = shape();
    const keys = grid();
    if (!visit || !keys || document.hidden) return;
    const { plat } = visit;
    const own = platforms().find((p) => p.id === plat.id);
    // Its place is gone, or the music, or its time: that was it, then.
    if (!own || !world.live() || Date.now() > until) return over();
    visit.plat = own;
    keys.append(tray);
    who = enter(world, visit, poked);
    hidden = front.hasAttribute('data-away');
    if (still) {
      if (visit.act === 'sit') who.sit();
      else who.pose(resting());
      return;
    }
    if (hidden) who.duck();
    else come();
  };

  /** Up over its ledge, and on with what it came for. */
  const come = () => {
    if (!who) return;
    if (visit?.act === 'peek') who.peep();
    else who.popUp();
    carryOn();
  };

  const carryOn = () => {
    const one = who;
    if (!one || !visit) return;
    if (Date.now() > until) return leave();
    // A tick later, by a timer of its own: whatever halts it in this same turn takes the job with it.
    void one
      .wait(0)
      .then(() => visit && perform(one, visit, night))
      .then(() => {
        if (who === one) leave();
      });
  };

  /** It leaves off what it was at. In the middle of a jump it comes down on the nearest ledge. */
  const hold = () => {
    if (!who) return;
    const { down } = who;
    who.halt();
    who.getUp();
    who.stick();
    // It was behind its ledge, on its way to another: up again, and not from one frame to the next.
    if (down && !hidden) who.popUp();
  };

  /** Down behind its ledge, and that was the visit. */
  const leave = () => {
    visit = null;
    clearTimeout(comeBack);
    comeBack = undefined;
    if (!who || leaving) return;
    if (still) return takeOff();
    who.duck();
    leaving = setTimeout(takeOff, DUCK_MS);
  };

  const over = () => {
    visit = null;
    takeOff();
  };

  const takeOff = () => {
    if (who && visit) {
      visit.plat = who.plat;
      visit.at = who.t;
    }
    who?.remove();
    who = null;
    ducked = false;
    clearTimeout(rolled);
    rolling = false;
    riding = false;
    clearTimeout(leaving);
    leaving = undefined;
    tray.remove();
  };

  /** The deck moves under it: it ducks, is taken off, and comes back when it is still. */
  const again = () => {
    clearTimeout(comeBack);
    comeBack = setTimeout(build, SETTLE_MS);
    clearTimeout(rolled);
    rolling = false;
    riding = false;
    if (!who || leaving) return;
    if (still) return takeOff();
    who.duck();
    leaving = setTimeout(takeOff, DUCK_MS);
  };

  /**
   * Under a finger or a cover it ducks and stops: a browser cannot run an animation by itself on
   * something that is not shown, and nobody would see it. Says whether anything changed.
   */
  const putAway = (away: boolean) => {
    for (const layer of [front, tray]) layer.toggleAttribute('data-away', away);
    if (away === hidden) return false;
    hidden = away;
    if (still || !who || leaving) return true;
    if (away) who.duck();
    // Up, only to go down again at the next look? It stays down, and comes up on the deck as it is.
    else if (changed()) again();
    else if (Date.now() > until || visit?.act === 'peek') over();
    else {
      who.getUp();
      who.stick(); // the key it stands on may have gone down meanwhile, or come up
      come();
    }
    return true;
  };

  // ---- the keys scroll ----

  let rolling = false;
  let rolled: ReturnType<typeof setTimeout> | undefined;
  let rolledFrom = 0;
  let riding = false;
  let frame = 0;
  let followUntil = 0;

  /** A key that is pressed, or comes in at the tray's foot, moves by itself too: it stays on it, frame by frame. */
  const follow = (ms: number) => {
    followUntil = Math.max(followUntil, performance.now() + ms);
    if (frame || !who) return;
    const step = () => {
      if (who?.rides) who.keepOn();
      frame = who && performance.now() < followUntil ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };

  const roll = () => {
    const keys = grid();
    if (!keys || !who || leaving) return;
    if (!rolling) {
      rolling = true;
      rolledFrom = keys.scrollTop;
    }
    if (!still) {
      if (!riding && (who.rides || who.crossing)) {
        hold();
        riding = true;
      }
      if (riding && Math.abs(keys.scrollTop - rolledFrom) > WHEE && who.now !== 'up')
        who.pose('up');
    }
    follow(ROLLED_MS);
    clearTimeout(rolled);
    rolled = setTimeout(rest, ROLLED_MS);
  };

  /** It has come to rest: on with its own, which for one that was carried off is coming back first. */
  const rest = () => {
    rolling = false;
    const was = riding;
    riding = false;
    if (!who) return;
    if (still) {
      if (!who.rides || who.plat.look()) return;
      const plat = visit?.act === 'ask' ? undefined : nearest(who, (p) => p.kind === 'key');
      if (plat) void who.turnUp(plat, who.t).then(() => who?.pose(resting()));
      else leave();
    } else if (was) {
      who.getUp();
      who.stick();
      if (!hidden) carryOn();
    }
  };

  /** A station on show that could be asked about now. */
  const unheard = () => {
    const known = played();
    const there = new Set(platforms().map((p) => p.id));
    const keys = [...(grid()?.querySelectorAll<HTMLElement>('.stkey') ?? [])].filter((key) => {
      const name = nameOf(key);
      return (
        there.has(idOf(key)) &&
        key.dataset.playing !== 'true' &&
        key.dataset.tuning !== 'true' &&
        key.getAttribute('aria-disabled') !== 'true' &&
        name !== null &&
        !known.has(name)
      );
    });
    return keys[Math.floor(Math.random() * keys.length)] ?? null;
  };

  /** Another station: its head turns. Ooooh. */
  const awe = (one: Actor) => {
    hold();
    void (async () => {
      await one.wait(one.arrival + 120);
      const key =
        document.querySelector('.stkey[data-tuning="true"]') ?? document.querySelector(LIVE);
      const r = key?.getBoundingClientRect();
      if (r) one.look(r.left + r.width / 2);
      one.pose('awe');
      await one.wait(1500);
      one.eyes(0);
      await one.hop(12);
      carryOn();
    })();
  };

  // A few times a second: is something in the way, has the deck changed, has its time come.
  const look = setInterval(() => {
    if (leaving || rolling || document.hidden) return;
    const away = inTheWay();
    if (putAway(away) || away) return;
    if (changed()) return again();
    if (comeBack) return;
    if (!who) {
      if (Date.now() >= dueAt && world.live() && !beenElsewhere()) arrive();
      return;
    }
    // Stop: it goes, too. Nothing on the deck moves when nothing plays.
    if (!world.live()) return leave();
    // A key that goes down takes whoever stands on it along, for as long as it moves.
    if (!who.moving && who.ride()) follow(TAPPED_MS);
    // Called off and begun again, an act could go on past its time. Not from the middle of a move.
    if (Date.now() > until && !who.moving) return leave();
    if (still && asked && !night.asking()) return leave();
    const playing = world.playing();
    const switched = playing !== null && heard !== null && playing !== heard;
    heard = playing;
    if (switched && !still && visit?.act !== 'peek') awe(who);
  }, 250);

  // A finger on a station key. A tap or a scroll sends nobody away: whoever stands there goes down
  // with the key. When it stays, the paper of its last songs comes out: first the one on that key
  // makes room, and then, since the paper will cover the deck, wherever it is.
  let ducked = false;
  let lift: ReturnType<typeof setTimeout> | undefined;
  let paper: ReturnType<typeof setTimeout> | undefined;
  let heldFor: ReturnType<typeof setTimeout> | undefined;
  const down = (event: Event) => {
    const target = event.target as Element;
    // Eyes go to wherever a finger lands.
    if (!still && who && !who.moving && !target.closest?.('.fig-hit'))
      who.look((event as PointerEvent).clientX);
    const key = target.closest?.('.stkey');
    if (!key) return;
    clearTimeout(lift);
    letGo();
    pressed = true;
    follow(TAPPED_MS);
    paper = setTimeout(() => {
      if (still || !who || leaving || who.plat.key !== key) return;
      who.duck();
      ducked = true;
    }, PAPER_MS);
    heldFor = setTimeout(() => {
      held = true;
      putAway(true);
    }, HELD_MS);
  };
  const letGo = () => {
    clearTimeout(paper);
    clearTimeout(heldFor);
  };
  const up = () => {
    if (!pressed) return;
    letGo();
    pressed = false;
    lifted = Date.now();
    follow(TAPPED_MS);
    clearTimeout(lift);
    lift = setTimeout(back, SETTLE_MS);
  };
  /** The finger is gone, and so is what it brought. */
  const back = () => {
    held = false;
    const was = ducked;
    ducked = false;
    if (putAway(inTheWay()) || hidden || !was || !who?.down || leaving) return;
    who.getUp();
    who.stick();
    who.popUp();
    if (!riding) carryOn();
  };
  const scrolled = (event: Event) => {
    if (!(event.target as Element).classList?.contains('keys-grid')) return;
    // It was no press: the finger came to scroll, and nobody needs to make room.
    if (pressed || held || ducked) {
      letGo();
      clearTimeout(lift);
      pressed = false;
      lifted = Date.now();
      back();
    }
    roll();
  };
  const seen = () => {
    clearTimeout(comeBack);
    comeBack = undefined;
    if (document.hidden) over();
    // Whoever comes back to the page is not met at the door.
    else dueAt = Math.max(dueAt, Date.now() + within(FIRST_MS));
  };

  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('scroll', scrolled, true);
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('resize', again);
  again();

  return () => {
    clearInterval(look);
    clearTimeout(lift);
    clearTimeout(comeBack);
    cancelAnimationFrame(frame);
    letGo();
    over();
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointercancel', up, true);
    document.removeEventListener('scroll', scrolled, true);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('resize', again);
  };
}

const idOf = (key: HTMLElement) => `k${key.dataset.station}`;

/** A key's station, from the name a screen reader hears ("WKCR 89.9, New York. ..."). */
function nameOf(key: Element): string | null {
  return key.getAttribute('aria-label')?.split(',')[0] ?? null;
}
