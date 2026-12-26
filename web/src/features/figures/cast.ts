// Who does what. The one with headphones chooses what to do and takes the asker's job; one of the
// crew sits on the strip; two walk the keys, one lurks behind them and two bounce by Last 10.
// engine.ts says when they come and go.
import { Actor } from './actor';
import { near, type Platform, type World } from './world';

/** How many creatures there are, in the order of `gather`. The first wears the headphones. */
export const CREW = 7;

const SIZE = { phones: 1.04, small: 0.82 };

const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;

export type Role = 'phones' | 'sitter' | 'walker' | 'lurker' | 'jumper';

/** What a creature needs to know of the evening, kept by engine.ts. */
export interface Night {
  /** The platform of the station being asked about, while one is. */
  asking(): string | null;
  /** A tap on the one with headphones. */
  poked(): void;
}

type Act = (f: Actor) => Promise<void>;

const ACTS = {
  wander: async (f) => {
    await f.walk(Math.random());
    await f.wait(500);
  },
  explore: async (f) => {
    const all = f.world.platforms().filter((p) => p.id !== f.plat.id && p.depth === 'front');
    all.sort(() => Math.random() - 0.5);
    for (const p of all.slice(0, 6)) if (await f.travel(p.id)) return;
  },
  peek: async (f) => {
    const all = f.world.platforms().filter((p) => p.depth === 'behind');
    const behind = all.find((p) => p.row === f.plat.row) ?? any(all);
    if (!behind || !(await f.travel(behind.id))) return;
    await f.walk(Math.random(), 0.8);
    const at = f.spot();
    if (!at) return;
    for (const d of [1, -1, 1]) {
      f.face(d);
      await f.wait(450);
    }
    f.pose('up');
    await f.glide({ x: at.x, y: at.y - 16 }, 260, { easing: 'ease-out' });
    f.pose('wave');
    await f.wait(700);
    await f.glide(at, 260, { easing: 'ease-in' });
    f.settle();
    f.pose('stand');
    await f.walk(Math.random());
  },
  dance: async (f) => {
    const playing = f.world.playing();
    if (playing && f.plat.id !== playing) await f.travel(playing);
    for (let i = 0; i < 10; i++) {
      f.pose(i % 2 ? 'dance1' : 'dance2');
      f.wiggle(
        [
          { transform: 'translateY(0)' },
          { transform: 'translateY(-4px)' },
          { transform: 'translateY(0)' },
        ],
        300,
      );
      await f.wait(320);
    }
    await f.hop(24);
  },
  cartwheel: async (f) => {
    const wide = () => {
      const r = f.plat.look();
      return r !== null && r.x2 - r.x1 >= 130;
    };
    if (!wide() && !((await f.travel('strip')) && wide())) return;
    await f.walk(f.t < 0.5 ? 0.1 : 0.9);
    const to = f.t < 0.5 ? 0.85 : 0.15;
    const end = f.spot(f.plat, to);
    if (!end) return;
    f.face(to - f.t);
    f.pose('star');
    // Round its middle, not its feet. The drawing is mirrored when facing left: one spin serves both.
    f.wiggle(
      [
        { transform: 'translateY(-18px) rotate(0) translateY(18px)' },
        { transform: 'translateY(-18px) rotate(1080deg) translateY(18px)' },
      ],
      1500,
      { easing: 'linear' },
    );
    await f.glide(end, 1500);
    f.t = to;
    await f.land();
    f.pose('up');
    await f.wait(500);
  },
  drum: async (f) => {
    for (let i = 0; i < 12; i++) {
      f.pose(i % 2 ? 'drum1' : 'drum2');
      await f.wait(i % 4 === 3 ? 360 : 180);
    }
  },
  stretch: async (f) => {
    f.pose('stretch');
    f.wiggle(
      [{ transform: 'scale(1)' }, { transform: 'scale(.92,1.12)' }, { transform: 'scale(1)' }],
      1400,
    );
    await f.wait(1500);
    f.sit();
    await f.wait(1400);
    f.getUp();
  },
} satisfies Record<string, Act>;

type Name = keyof typeof ACTS;
const LIKES: Record<Name, number> = {
  explore: 3,
  wander: 2,
  peek: 2,
  dance: 2,
  cartwheel: 1.5,
  drum: 1,
  stretch: 0.7,
};

/** How far a ledge is from where a creature is now, wherever its key has gone. */
const farFrom = (f: Actor) => {
  const at = f.here;
  return (p: Platform) => {
    const r = p.look();
    if (!r) return Number.POSITIVE_INFINITY;
    return Math.hypot(Math.max(r.x1 - at.x, at.x - r.x2, 0), r.y - at.y);
  };
};

/** The ledge that shows nearest to where its own went out of sight. */
export function nearest(f: Actor, fits: (p: Platform) => boolean): Platform | undefined {
  const far = farFrom(f);
  return f.world
    .platforms()
    .filter(fits)
    .sort((a, b) => far(a) - far(b))[0];
}

/** Turns up again on a ledge that shows, when its own has gone out of sight. */
async function comeBack(f: Actor, fits: (p: Platform) => boolean): Promise<void> {
  if (f.spot()) return;
  const p = nearest(f, fits);
  if (p) await f.turnUp(p, 0.2 + Math.random() * 0.6);
  await f.wait(p ? 300 : 1200);
}

/** After Stop, or with nothing on: down it lies, and nothing moves until something plays. */
async function sleep(f: Actor) {
  f.sit();
  await f.wait(1400);
  f.lie();
  while (!f.world.live()) await f.wait(400);
  f.getUp();
  f.pose('stretch');
  await f.wait(900);
}

/**
 * The asker's job (idea B): goes to the station's key, jumps on it and points down at it until the
 * key is pressed or the engine gives up. Only a press on the key itself tunes.
 */
async function ask(f: Actor, night: Night) {
  const goal = night.asking();
  if (!goal) return;
  if (f.plat.id !== goal && !(await f.travel(goal))) {
    const p = f.world.platforms().find((o) => o.id === goal);
    if (!p) return;
    f.plat = p;
    f.t = 0.7;
    f.stick();
  }
  while (night.asking() === goal) {
    await f.hop(20);
    await f.hop(20);
    f.pose('point');
    f.wiggle(
      [
        { transform: 'translateY(0)' },
        { transform: 'translateY(-4px)' },
        { transform: 'translateY(0)' },
      ],
      300,
      { iterations: 4 },
    );
    await f.wait(1700);
  }
}

/** The one with headphones: things it likes to do, not the same twice, and it tires. */
async function lead(f: Actor, night: Night) {
  const last: Name[] = [];
  let energy = 1;
  let heard = f.world.playing();
  const choose = (): Name => {
    if (energy < 0.25) return 'stretch';
    const odds = (Object.keys(LIKES) as Name[]).map(
      (name) => [name, LIKES[name] * (last.includes(name) ? 0.15 : 1)] as const,
    );
    let roll = Math.random() * odds.reduce((sum, [, w]) => sum + w, 0);
    for (const [name, weight] of odds) {
      roll -= weight;
      if (roll <= 0) return name;
    }
    return 'wander';
  };
  for (;;) {
    f.getUp();
    // First back to where it is seen, and only then to sleep.
    await comeBack(f, (p) => p.depth === 'front');
    if (!f.world.live()) await sleep(f);
    if (night.asking()) await ask(f, night);
    else {
      // The music moved: it goes to it. It follows the music and never changes it.
      const playing = f.world.playing();
      const name = playing && playing !== heard ? 'dance' : choose();
      heard = playing;
      last.unshift(name);
      last.length = Math.min(last.length, 2);
      energy = name === 'stretch' ? 1 : energy - 0.1;
      await ACTS[name](f);
    }
    f.pose('stand');
    await f.wait(500 + Math.random() * 1600);
  }
}

/** Walks about, or lurks in behind the keys. No tap area: a finger goes through. */
async function loiter(f: Actor, behind: boolean, night: Night) {
  const depth = behind ? 'behind' : 'front';
  const fits = (p: Platform) =>
    p.depth === depth && p.kind !== 'rim' && p.id !== 'last10' && p.id !== night.asking();
  // One that was carried out of sight does not dawdle.
  await f.wait(f.spot() ? 300 + Math.random() * 1500 : Math.random() * 250);
  for (;;) {
    if (!f.spot() || f.plat.depth !== depth || f.plat.id === night.asking()) {
      const p = nearest(f, fits);
      if (p) await f.turnUp(p, 0.2 + Math.random() * 0.6);
      await f.wait(p ? 600 : 1200);
      continue;
    }
    if (!f.world.live()) {
      f.sit();
      while (!f.world.live()) await f.wait(600);
      f.getUp();
    }
    const next = behind ? [] : f.world.platforms().filter((p) => fits(p) && near(f.plat, p, 1));
    if (Math.random() < 0.55 || next.length === 0) await f.walk(Math.random(), behind ? 0.7 : 1);
    else await f.cross(any(next), 0.2 + Math.random() * 0.6);
    const what = behind ? 'stand' : any(['stand', 'stand', 'wave', 'sit'] as const);
    if (what === 'sit') f.sit();
    else f.pose(what);
    await f.wait(900 + Math.random() * 2400);
    f.getUp();
  }
}

/** Jumps on the Last 10 key, never quite getting it down. `home` is its own end of the key. */
async function bounce(f: Actor, after: number, home: number) {
  await f.wait(after);
  for (;;) {
    await comeBack(f, (p) => p.id === 'last10');
    // Off it, as after a tower on the strip: back it goes, by jumps if there is a way.
    if (f.plat.id !== 'last10') {
      const key = f.world.platforms().find((p) => p.id === 'last10');
      if (key && !(await f.travel('last10'))) {
        f.plat = key;
        f.t = home;
        f.stick();
      }
      if (f.plat.id === 'last10') await f.walk(home);
    }
    if (f.world.live()) {
      f.getUp();
      await f.hop(16);
    } else f.sit();
    await f.wait(900);
  }
}

/** One on the strip that sits, and waves when the song changes. */
async function sitting(f: Actor) {
  const song = () => document.querySelector('[data-slot="strip-announce"]')?.textContent ?? '';
  f.sit();
  let heard = song();
  for (;;) {
    await f.wait(400);
    const now = song();
    if (now === heard) continue;
    heard = now;
    f.pose('wave');
    await f.wait(1600);
    f.sit();
  }
}

/** The one with headphones has a small tap area of its own: a tap there is for it and never tunes. */
function tappable(f: Actor, night: Night) {
  const hit = document.createElement('div');
  hit.className = 'fig-hit';
  hit.addEventListener('pointerdown', () => night.poked());
  f.el.append(hit);
}

export interface Member {
  who: Actor;
  role: Role;
}

/** All of them that have somewhere to be, each with its job, and none of them begun. */
export function gather(world: World, night: Night, count = CREW): Member[] {
  const all = world.platforms();
  const by = (id: string) => all.find((p) => p.id === id);
  const keys = all.filter((p) => p.kind === 'key' && p.id !== night.asking());
  const behind = all.filter((p) => p.depth === 'behind');
  const members: Member[] = [];
  const add = (
    role: Role,
    plat: Platform | undefined,
    options: { at?: number; size?: number; phones?: boolean },
    job?: (f: Actor) => Promise<void>,
  ) => {
    if (!plat || members.length >= count) return;
    const tuft = members.length;
    const who = new Actor(world, plat, { size: SIZE.small, tuft, ...options });
    who.el.dataset.role = role;
    // A tick later, by a timer of its own: whatever halts it in this same turn takes the job with it.
    // A job halted only once it is under way could go on, past a step it did not have to wait for.
    if (job && !world.still) who.job = () => void who.wait(who.arrival).then(() => job(who));
    members.push({ who, role });
  };
  add('phones', by('strip') ?? keys[0], { size: SIZE.phones, phones: true, at: 0.35 }, (f) =>
    lead(f, night),
  );
  const [phones] = members;
  if (phones) tappable(phones.who, night);
  // The strip is folded when nothing plays, and has no room to sit on.
  add('sitter', world.live() ? by('strip') : undefined, { at: 0.82 }, sitting);
  add('walker', keys[keys.length - 2], {}, (f) => loiter(f, false, night));
  add('walker', keys[4] ?? keys[0], {}, (f) => loiter(f, false, night));
  add('lurker', behind[behind.length - 1], { size: 0.8 }, (f) => loiter(f, true, night));
  add('jumper', by('last10'), { at: 0.12, size: 0.74 }, (f) => bounce(f, 500, 0.12));
  add('jumper', by('last10'), { at: 0.88, size: 0.74 }, (f) => bounce(f, 1150, 0.88));
  if (world.still) {
    members.forEach(({ who, role }, i) => {
      if (role === 'sitter' || role === 'phones' || (role !== 'lurker' && i % 2 === 0)) who.sit();
    });
  }
  return members;
}
