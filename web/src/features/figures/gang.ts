// The things they do together (#277): all heads turn when the station changes, and now and then,
// unasked, a stare, a count-in or a tower that does not last.
import type { Actor } from './actor';

export type Together = 'awe' | 'stare' | 'conduct' | 'tower';
export const UNASKED: readonly Together[] = ['stare', 'conduct', 'tower'];

const all = (crew: Actor[], f: (who: Actor, i: number) => Promise<void>) =>
  Promise.all(crew.map(f));
const bounce = (high: number): Keyframe[] => [
  { transform: 'translateY(0)' },
  { transform: `translateY(${-high}px)` },
  { transform: 'translateY(0)' },
];

export const GANG: Record<Together, (crew: Actor[]) => Promise<void>> = {
  // A key goes down: every head turns at once. Ooooh. Then one little hop, all together.
  awe: async (crew) => {
    const [first] = crew as [Actor];
    const playing = first.world
      .platforms()
      .find((p) => p.id === first.world.playing())
      ?.look();
    const x = playing ? (playing.x1 + playing.x2) / 2 : window.innerWidth / 2;
    await first.wait(120);
    for (const f of crew) {
      f.look(x);
      f.pose('awe');
      f.wiggle(
        [{ transform: 'scale(1)' }, { transform: 'scale(.94,1.1)' }, { transform: 'scale(1)' }],
        1700,
      );
    }
    await first.wait(1700);
    await all(crew, (f) => f.hop(14));
  },
  // For no reason anyone can see, all of them stop and look straight out of the glass.
  stare: async (crew) => {
    for (const f of crew) {
      f.pose('stand');
      f.face(1);
      f.eyes(0);
    }
    const last = crew[crew.length - 1] as Actor;
    await last.wait(2600);
    last.pose('wave'); // one of them breaks
    await last.wait(700);
    last.pose('stand');
    await last.wait(500);
  },
  // The one with headphones counts them in, and they move exactly on the beat. Practised?
  conduct: async (crew) => {
    const [lead, ...others] = crew as [Actor, ...Actor[]];
    for (const f of others) f.look(lead.here.x);
    lead.pose('point');
    await lead.wait(700);
    for (let i = 0; i < 8; i++) {
      lead.pose(i % 2 ? 'dance1' : 'dance2');
      others.forEach((f, n) => {
        f.pose((i + n) % 2 ? 'dance1' : 'dance2');
        f.wiggle(bounce(6), 300);
      });
      await lead.wait(380);
    }
    lead.pose('up');
    for (const f of others) f.pose('stand');
    await lead.wait(600);
    const late = others[0];
    if (!late) return;
    late.pose('dance1'); // and one of them was not listening
    await lead.wait(500);
    lead.face(late.here.x - lead.here.x);
    await lead.wait(500);
    late.pose('stand');
  },
  // Three of them make themselves tall. It does not last.
  tower: async (crew) => {
    const [first] = crew as [Actor];
    const flat = first.world.platforms().find((p) => p.id === 'strip');
    if (!flat || crew.length < 3) return;
    const three = [first, ...crew.slice(-2)];
    const front = first.world.host('front');
    // On the head below.
    const high = (i: number) => three.slice(0, i).reduce((sum, f) => sum + 33 * f.size, 0);
    await all(three, async (f, i) => {
      const to = f.spot(flat, 0.45);
      if (!to) return;
      const from = f.spot() ?? to;
      f.pose('up');
      await f.glide({ x: to.x, y: to.y - high(i) }, 650 + i * 250, {
        via: { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 50 - high(i) },
        host: front,
      });
      f.plat = flat;
      f.t = 0.45;
      f.lift = high(i);
      f.settle();
      f.pose(i === 2 ? 'wave' : 'stand');
    });
    for (const f of crew) {
      if (three.includes(f)) continue;
      f.look(first.here.x);
      f.pose('awe');
    }
    three.forEach((f, i) => {
      const sway = [0, i * 5, -i * 7, i * 9].map((x) => ({ transform: `translateX(${x}px)` }));
      f.wiggle(sway, 1500);
    });
    await first.wait(1500);
    await all(three, async (f, i) => {
      f.lift = 0;
      if (i === 0) return f.tumble();
      const t = i === 1 ? 0.24 : 0.68;
      const to = f.spot(flat, t);
      if (!to) return;
      f.pose('star');
      await f.glide(to, 420, {
        via: { x: (f.here.x + to.x) / 2, y: to.y - high(i) - 20 },
        host: front,
      });
      f.t = t;
      f.settle();
      await f.tumble();
    });
    await first.wait(400);
  },
};
