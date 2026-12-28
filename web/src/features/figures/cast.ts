// What one of them comes to do. A visit is one creature and one act, some seconds long: it comes up from
// behind a ledge, does its thing and goes down again. engine.ts says when, which is seldom.
import { Actor } from './actor';
import { near, type Platform, type World } from './world';

/** So tall that it fits under the words of the key above, hair and all (`HEADROOM`, world.ts). */
const SIZE = { phones: 0.88, plain: 0.8 };

const any = <T>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** How often each comes, against the others. The cartwheel is the rare one. */
const ODDS = { stroll: 3, sit: 3, peek: 3, dance: 2, ask: 2, cartwheel: 0.6 };
export type Act = keyof typeof ODDS;

/** The longest a visit goes on, whatever comes between. */
export const VISIT_MS = 24_000;
/** Room for a cartwheel. */
const WIDE = 130;

export interface Visit {
  act: Act;
  phones: boolean;
  /** Which sprig of hair, when it wears no headphones. */
  tuft: number;
  /** Where it comes up. */
  plat: Platform;
  at: number;
}

const wide = (p: Platform) => {
  const r = p.look();
  return r !== null && r.x2 - r.x1 >= WIDE;
};
/** How far along a ledge the middle of its seat is, or somewhere on it. */
const seated = (p: Platform): number => {
  const [r, seat] = [p.look(), p.seat()];
  if (!r || !seat) return 0.5;
  return (between(seat.x1, seat.x2) - r.x1) / (r.x2 - r.x1);
};

/**
 * Who comes, and to do what; null when there is no place for anybody. `asked` is the ledge of a station
 * this device has not heard, when one may be asked about. `hello`: the one that comes at once when the
 * figures are switched on is always the one with headphones, out for a walk.
 */
export function choose(world: World, asked: string | null, hello = false): Visit | null {
  const all = world.platforms();
  const keys = all.filter((p) => p.kind === 'key');
  const strip = all.find((p) => p.kind === 'strip');
  const where: Record<Act, () => Platform | undefined> = {
    stroll: () => any(keys),
    sit: () => (strip?.seat() ? strip : any(keys)),
    // Not on a key: that scrolls, and one that holds on to its edge has no way to ride along.
    peek: () => strip,
    dance: () => keys.find((p) => p.id === world.playing()),
    ask: () => keys.find((p) => p.id === asked),
    cartwheel: () => (strip && wide(strip) ? strip : keys.find(wide)),
  };
  const left = hello ? (['stroll'] as Act[]) : (Object.keys(ODDS) as Act[]);
  while (left.length) {
    let roll = Math.random() * left.reduce((sum, act) => sum + ODDS[act], 0);
    const act =
      left.find((one) => {
        roll -= ODDS[one];
        return roll < 0;
      }) ?? (left[0] as Act);
    const plat = where[act]();
    if (plat) {
      const phones = hello || act === 'dance' || act === 'ask';
      const at =
        act === 'sit' ? seated(plat) : act === 'cartwheel' ? any([0.1, 0.9]) : between(0.2, 0.8);
      return { act, phones, tuft: Math.floor(Math.random() * 4), plat, at: at ?? 0.5 };
    }
    left.splice(left.indexOf(act), 1);
  }
  return null;
}

export function enter(world: World, { act, phones, tuft, plat, at }: Visit, poked: () => void) {
  const who = new Actor(world, plat, {
    size: phones ? SIZE.phones : SIZE.plain,
    at,
    phones,
    tuft,
  });
  who.el.dataset.act = act;
  if (phones) tappable(who, poked);
  return who;
}

/** The ledge that shows nearest to where its own went out of sight. */
export function nearest(f: Actor, fits: (p: Platform) => boolean): Platform | undefined {
  const at = f.here;
  const far = (p: Platform) => {
    const r = p.look();
    if (!r) return Number.POSITIVE_INFINITY;
    return Math.hypot(Math.max(r.x1 - at.x, at.x - r.x2, 0), r.y - at.y);
  };
  return f.world
    .platforms()
    .filter(fits)
    .sort((a, b) => far(a) - far(b))[0];
}

const nod: Keyframe[] = [
  { transform: 'translateY(0)' },
  { transform: 'translateY(-4px)' },
  { transform: 'translateY(0)' },
];

async function wave(f: Actor) {
  f.pose('wave');
  await f.idle(900);
  f.pose('stand');
}

/** Eyes left, eyes right. */
async function lookAbout(f: Actor, ms = 650) {
  for (const side of [1, -1]) {
    f.face(side);
    f.eyes(1.3);
    await f.idle(ms);
  }
  f.eyes(0);
}

export interface Night {
  /** Whether the station it asks about is still not on. */
  asking(): boolean;
}

/** Each from the moment it stands on its ledge, up to when it is ready to go. */
const ACTS: Record<Act, (f: Actor, night: Night) => Promise<void>> = {
  /** Along its key, over to the next one, and a wave. */
  stroll: async (f) => {
    await f.idle(500);
    await f.walk(f.t < 0.5 ? 0.9 : 0.1);
    await lookAbout(f);
    // One in its own row: a climb would go right over the words of a key.
    const beside = (p: Platform) =>
      p.kind === 'key' &&
      near(f.plat, p, 1) &&
      Math.abs((p.look()?.y ?? 0) - (f.plat.look()?.y ?? 0)) < 20;
    const next = any(f.world.platforms().filter(beside));
    const [here, there] = [f.plat.look(), next?.look()];
    if (next && here && there) {
      const right = there.x1 > here.x1;
      await f.walk(right ? 1 : 0);
      await f.cross(next, right ? 0.15 : 0.85);
      await f.idle(500);
      await f.walk(0.5);
    }
    f.face(1);
    await wave(f);
    await f.idle(500);
  },
  /** On the edge with its legs over it. It waves when the song changes. */
  sit: async (f) => {
    const song = () => document.querySelector('[data-slot="strip-announce"]')?.textContent ?? '';
    let heard = song();
    for (let i = 0; i < 12; i++) {
      f.sit();
      if (i % 4 === 2) await f.idle(1300);
      else {
        await f.wait(450);
        f.pose('swing');
        await f.wait(450);
        f.pose('sit');
        await f.wait(400);
      }
      if (i % 4 === 3) f.look(f.here.x + (i % 8 === 3 ? 60 : -60));
      if (song() === heard) continue;
      heard = song();
      f.getUp();
      await wave(f);
    }
    f.getUp();
    await f.idle(400);
  },
  /** Only its eyes and its hands (`peep`, which brings it up). */
  peek: async (f) => {
    await f.wait(300);
    await lookAbout(f, 800);
    f.blink();
    await f.wait(700);
  },
  /** On the key of the station that plays. */
  dance: async (f) => {
    await f.idle(400);
    // The music moved: it goes to it. It follows the music and never changes it.
    const playing = f.world.playing();
    if (playing && f.plat.id !== playing) await f.travel(playing);
    for (let i = 0; i < 16; i++) {
      f.pose(i % 2 ? 'dance1' : 'dance2');
      f.wiggle(nod, 300);
      await f.wait(340);
    }
    await f.hop(20);
    await f.idle(600);
  },
  /** Points at a station this device has never played. Only a press on the key itself tunes. */
  ask: async (f, night) => {
    for (let i = 0; i < 5 && night.asking(); i++) {
      await f.hop(18);
      f.pose('point');
      f.wiggle(nod, 300, { iterations: 4 });
      await f.wait(2200);
    }
    f.pose('stand');
  },
  /** From one end to the other. And gone. */
  cartwheel: async (f) => {
    await f.idle(500);
    const to = f.t < 0.5 ? 0.9 : 0.1;
    const [from, end] = [f.spot(), f.spot(f.plat, to)];
    if (!from || !end) return;
    f.face(end.x - from.x);
    f.pose('up');
    await f.wait(350);
    f.pose('star');
    // A wheel this size goes round once in about 75 px. Round its middle, not its feet; the drawing is
    // mirrored when facing left, and the turn is the box's own.
    const far = Math.abs(end.x - from.x);
    const turn = Math.max(1, Math.round(far / 75)) * Math.sign(end.x - from.x) * 360;
    const middle = Math.round(19 * f.size);
    const ms = far * 5.5;
    const round = (deg: number) => ({
      transform: `translateY(-${middle}px) rotate(${deg}deg) translateY(${middle}px)`,
    });
    f.wiggle([round(0), round(turn)], ms, { easing: 'linear' });
    await f.glide(end, ms);
    f.t = to;
    await f.land();
    f.pose('up');
    await f.wait(600);
  },
};

/** Does what it came for, and says when it has. */
export async function perform(f: Actor, { act }: Visit, night: Night): Promise<void> {
  await f.wait(f.arrival);
  // Its ledge went out of sight with the keys: up it comes on the nearest that shows.
  if (!f.spot()) {
    const plat = nearest(f, (p) => p.kind === f.plat.kind);
    if (!plat || act === 'ask') return;
    await f.turnUp(plat, between(0.2, 0.8));
  }
  await ACTS[act](f, night);
}

/** One with headphones has a small tap area of its own: a tap there is for it and never tunes. */
function tappable(f: Actor, poked: () => void) {
  const hit = document.createElement('div');
  hit.className = 'fig-hit';
  hit.addEventListener('pointerdown', poked);
  f.el.append(hit);
}
