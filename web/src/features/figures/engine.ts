// The creatures' stage: a layer over the page, and one behind the station keys. It looks at the deck
// as it is drawn (the tray, the keys, the strip). Whenever the deck moves under them they duck, and
// pop up near where they were when it is still, one after another (Miles, 26 Dec 2026).
import { DUCK_MS } from './actor';
import { CREW, gather, type Member, type Night } from './cast';
import { GANG, type Together, UNASKED } from './gang';
import { askedToday, noteAsked, played } from './memory';
import { LIVE, type Platform, type Point, platforms, type World, wholeKeys } from './world';

/** The one with headphones asks about a station once the page has been up this long. */
const ASK_AFTER_MS = 8000;
/** And gives up after this long. */
const ASK_FOR_MS = 45_000;
/** How long the deck must be still before they come back. */
const SETTLE_MS = 700;
/** They come up one after another, this far apart. */
const APART_MS = 60;
/** They do something unasked again and again, each time after a new wait somewhere between these. */
const UNASKED_MIN_MS = 30_000;
const UNASKED_MAX_MS = 120_000;

/** The station asked about, if one is being asked: it outlasts a scroll, which takes them all off. */
let asking: { name: string; until: number } | null = null;
/** What played when they last looked, so that they turn to a change they were away for. */
let heard: string | null | undefined;
/** When the next unasked thing is due: it outlasts a scroll, which takes them all off. */
let unaskedAt: number | null = null;

/** As if the page had just opened (tests). */
export function forgetVisit(): void {
  asking = null;
  heard = undefined;
  unaskedAt = null;
}

/** A cover taped over the page, the paper of Last 10 out of its key or in flight, or "Try again". */
const IN_THE_WAY = '.taped, .slip-layer, .player-gone';

export interface StageOptions {
  /** Reduce motion: they stand and sit, and nothing moves. */
  still: boolean;
  askAfterMs?: number;
  count?: number;
}

export function stage(front: HTMLElement, options: StageOptions): () => void {
  const { still, askAfterMs = ASK_AFTER_MS, count = CREW } = options;
  const behind = document.createElement('div');
  behind.className = 'figures figures-behind';
  behind.setAttribute('aria-hidden', 'true');
  const grid = () => document.querySelector<HTMLElement>('.keys-grid');
  const strip = () => document.querySelector('.shell-strip .strip');
  const born = Date.now();
  let members: Member[] = [];
  let comeBack: ReturnType<typeof setTimeout> | undefined;
  /** Ducking before they are taken off. */
  let leaving: ReturnType<typeof setTimeout> | undefined;
  /** Where each was when it was taken off. */
  let before = new Map<string, { id: string; t: number; at: Point | null }>();
  let pressed = false;
  let sizes = '';
  let wasLive = false;
  /** Raised by each thing they do together, which drops the one before. */
  let gathered = 0;
  let together = false;

  const world: World = {
    platforms,
    host: (depth) => (depth === 'front' ? front : behind),
    live: () => document.querySelector(LIVE) !== null,
    playing: () => {
      const key =
        document.querySelector<HTMLElement>('.stkey[data-tuning="true"]') ??
        document.querySelector<HTMLElement>('.stkey[data-playing="true"]');
      return key ? `k${key.dataset.station}` : null;
    },
    still,
  };

  const shape = () =>
    [grid(), strip(), document.querySelector('.shell-deck')]
      .map((el) => el && `${el.clientWidth}x${el.clientHeight}`)
      .join();

  const keyFor = (name: string) => {
    const tray = grid();
    return tray ? (wholeKeys(tray).find((k) => nameOf(k) === name) ?? null) : null;
  };

  /** Everyone leaves off what they were at, and stands on their ledge. */
  const drop = () => {
    gathered++;
    together = false;
    for (const { who } of members) {
      who.halt();
      who.graceful = false;
      who.getUp();
      who.stick();
    }
  };

  const popUp = () => {
    members.forEach(({ who }, i) => {
      who.popUp(i * APART_MS);
    });
  };

  /** And gets on with their own. */
  const carryOn = (but?: Member['who']) => {
    drop();
    begin(but);
  };

  const begin = (but?: Member['who']) => {
    for (const { who, role } of members) {
      if (who === but) continue;
      if (who.job) who.job();
      else if (role === 'sitter') who.sit();
    }
  };

  const duck = () => {
    gathered++;
    together = false;
    for (const { who } of members) {
      who.graceful = false;
      who.duck();
    }
  };

  /** The deck is not as it was when they came: they have to be put on it anew. */
  const changed = () => {
    if (shape() !== sizes) {
      sizes = shape();
      return true;
    }
    if (count < 2 || !members.length) return false;
    // The strip opened or folded without changing the sizes above, or the sound started or stopped.
    const room = (strip()?.getBoundingClientRect().height ?? 0) > 60;
    return members.some((m) => m.role === 'sitter') !== (world.live() && room);
  };

  let hidden = false;
  /**
   * Under a finger or a cover they duck and stop: a browser cannot run an animation by itself on
   * something that is not shown, and nobody would see it. Says whether anything changed.
   */
  const putAway = (away: boolean) => {
    for (const layer of [front, behind]) layer.toggleAttribute('data-away', away);
    if (away === hidden) return false;
    hidden = away;
    if (!still) {
      if (away) duck();
      // Not those about to be taken off: they come back with the others.
      else if (leaving) return true;
      // Up, only to go down again at the next look? They stay down, and come up on the deck as it is.
      else if (changed()) again();
      else {
        for (const { who } of members) {
          who.getUp();
          who.stick(); // the key it stands on may have gone down meanwhile, or come up
        }
        popUp();
        begin();
      }
    }
    return true;
  };

  const night: Night = {
    asking: () => {
      const key = asking && keyFor(asking.name);
      return key ? `k${key.dataset.station}` : null;
    },
    poked: () => {
      const who = members[0]?.who;
      if (!who) return;
      navigator.vibrate?.(12);
      // Under "reduce motion" it only changes its pose.
      if (still) {
        who.pose(who.now === 'wave' ? (asking ? 'point' : 'sit') : 'wave');
        return;
      }
      // The others go back to their own; this one has its hop first.
      if (together) carryOn(who);
      who.halt();
      who.getUp();
      who.stick();
      void (async () => {
        await who.wait(who.arrival);
        await who.hop(26);
        who.pose('wave');
        await who.wait(900);
        who.job?.();
      })();
    },
  };

  const all = async (name: Together) => {
    if (still || members.length === 0 || !world.live()) return;
    drop();
    const mine = gathered;
    together = true;
    for (const { who } of members) who.graceful = true;
    // One that was caught in the air lands first.
    const landing = Math.max(...members.map(({ who }) => who.arrival));
    if (landing) await members[0]?.who.wait(landing);
    if (mine !== gathered) return;
    await GANG[name](members.map((m) => m.who));
    if (mine === gathered) carryOn();
  };

  /** Each by its part, the second walker as the second. */
  const byPart = () => {
    const seen = new Map<string, number>();
    return members.map((member) => {
      const nth = seen.get(member.role) ?? 0;
      seen.set(member.role, nth + 1);
      return [`${member.role}${nth}`, member.who] as const;
    });
  };

  /** Back on the ledge it was on, or the nearest one to it that is there now. */
  const putBack = () => {
    const all = platforms();
    for (const [part, who] of byPart()) {
      const was = before.get(part);
      if (!was || who.plat.id === 'last10' || who.plat.id === night.asking()) continue;
      const { depth } = who.plat;
      const far = (p: Platform) => {
        const r = p.look();
        if (!r || !was.at) return Number.POSITIVE_INFINITY;
        const aside = Math.max(r.x1 - was.at.x, was.at.x - r.x2, 0);
        return Math.hypot(aside, r.y - was.at.y);
      };
      const fits = all.filter(
        (p) => p.depth === depth && p.kind !== 'bottom' && p.id !== night.asking(),
      );
      const own = all.find((p) => p.id === was.id);
      if (!own && !was.at) continue;
      const plat = own ?? fits.sort((a, b) => far(a) - far(b))[0];
      if (!plat) continue;
      who.plat = plat;
      who.t = was.t;
      who.stick();
    }
  };

  const clear = () => {
    clearTimeout(comeBack);
    takeOff();
  };

  const remember = () => {
    // Said already as they ducked: since then the keys have moved on under them.
    if (!members.length || leaving) return;
    before = new Map(
      byPart().map(([part, who]) => [part, { id: who.plat.id, t: who.t, at: who.spot() }]),
    );
  };

  const takeOff = () => {
    remember();
    gathered++;
    together = false;
    for (const { who } of members) who.remove();
    members = [];
    clearTimeout(leaving);
    leaving = undefined;
    behind.remove();
  };

  const build = () => {
    clear();
    const tray = grid();
    if (!tray || document.hidden) return;
    sizes = shape();
    wasLive = world.live();
    // Just before the list of keys, so that the keys are painted over it.
    tray.before(behind);
    members = gather(world, night, count);
    // Built under a finger or a cover, they wait to be seen.
    hidden = front.hasAttribute('data-away');
    if (!still) putBack();
    if (hidden || still) return;
    popUp();
    begin();
  };

  const soon = (ms = SETTLE_MS) => {
    clearTimeout(comeBack);
    comeBack = setTimeout(build, ms);
  };
  /** The deck moves: they duck, are taken off, and come back when it is still. */
  const again = () => {
    if (still || !members.length) takeOff();
    else if (!leaving) {
      duck();
      remember();
      leaving = setTimeout(takeOff, DUCK_MS);
    }
    soon();
  };

  /** A station on show that could be asked about now. */
  const unheard = () => {
    const tray = grid();
    if (!tray) return null;
    const known = played();
    const keys = wholeKeys(tray).filter((key) => {
      const name = nameOf(key);
      return (
        key.dataset.playing !== 'true' &&
        key.dataset.tuning !== 'true' &&
        key.getAttribute('aria-disabled') !== 'true' &&
        name !== null &&
        !known.has(name)
      );
    });
    return keys[Math.floor(Math.random() * keys.length)] ?? null;
  };

  const ask = () => {
    const lead = members[0]?.who;
    if (!lead) return;
    if (asking) {
      const key = keyFor(asking.name);
      const taken = key?.dataset.playing === 'true' || key?.dataset.tuning === 'true';
      if (taken || Date.now() > asking.until) {
        asking = null;
        if (still) again();
        else carryOn();
      } else if (still && key) pointAt(lead, key);
      return;
    }
    if (together || Date.now() - born < askAfterMs || !world.live() || askedToday()) return;
    const key = unheard();
    const name = key && nameOf(key);
    if (!name) return;
    noteAsked();
    asking = { name, until: Date.now() + ASK_FOR_MS };
    if (!still) carryOn();
  };

  /** Under "reduce motion" it does not travel or jump: it is simply there, pointing. */
  const pointAt = (lead: Member['who'], key: HTMLElement) => {
    const goal = `k${key.dataset.station}`;
    if (lead.plat.id === goal) return;
    const plat = platforms().find((p) => p.id === goal);
    if (!plat) return;
    lead.plat = plat;
    lead.t = 0.7;
    lead.getUp();
    lead.stick();
    lead.pose('point');
  };

  const unbidden = () => {
    if (still || !world.live()) return;
    const next = () =>
      Date.now() + UNASKED_MIN_MS + Math.random() * (UNASKED_MAX_MS - UNASKED_MIN_MS);
    unaskedAt ??= next();
    if (together || asking || Date.now() < unaskedAt) return;
    unaskedAt = next();
    void all(UNASKED[Math.floor(Math.random() * UNASKED.length)] as Together);
  };

  // A few times a second: is something in the way, has the deck changed, has a thing's time come.
  const look = setInterval(() => {
    if (leaving) return;
    const away = pressed || document.querySelector(IN_THE_WAY) !== null;
    // Just back, their jobs have only now started: anything new waits for the next look.
    if (putAway(away) || away || document.hidden) return;
    if (changed()) return again();
    if (members.length === 0) return;
    const live = world.live();
    if (live !== wasLive) {
      wasLive = live;
      // Stop: everyone drops what they are doing at once, and settles where they are.
      if (!live && !still) carryOn();
    }
    // A key that goes down takes whoever stands on it along.
    for (const { who } of members) if (!who.moving) who.ride();
    const playing = world.playing();
    const switched = heard !== undefined && playing !== null && playing !== heard;
    heard = playing;
    ask();
    if (switched) void all('awe');
    else unbidden();
  }, 250);

  // A finger on a station key: the paper of its last songs may come out right where they walk.
  let lift: ReturnType<typeof setTimeout> | undefined;
  const down = (event: Event) => {
    const target = event.target as Element;
    // Eyes go to wherever a finger lands.
    if (!still && world.live() && !target.closest?.('.fig-hit')) {
      for (const { who } of members) who.look((event as PointerEvent).clientX);
    }
    if (!target.closest?.('.stkey')) return;
    clearTimeout(lift);
    pressed = true;
    putAway(true);
  };
  const up = () => {
    if (!pressed) return;
    clearTimeout(lift);
    lift = setTimeout(() => {
      pressed = false;
      putAway(document.querySelector(IN_THE_WAY) !== null);
    }, SETTLE_MS);
  };
  const scrolled = (event: Event) => {
    if ((event.target as Element).classList?.contains('keys-grid')) again();
  };
  const seen = () => (document.hidden ? clear() : soon());

  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('scroll', scrolled, true);
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('resize', again);
  soon();

  return () => {
    clearInterval(look);
    clearTimeout(lift);
    clear();
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointercancel', up, true);
    document.removeEventListener('scroll', scrolled, true);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('resize', again);
  };
}

/** A key's station, from the name a screen reader hears ("WKCR 89.9, New York. ..."). */
function nameOf(key: Element): string | null {
  return key.getAttribute('aria-label')?.split(',')[0] ?? null;
}
