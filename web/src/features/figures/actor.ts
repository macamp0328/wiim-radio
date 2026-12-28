// One creature: where it is, its pose, and the moves it can make. It moves by transform and opacity
// alone, its shadow lies on the ledge under it and never goes up with it, and its timers are its own: `halt` forgets them, so
// whatever it was in the middle of simply never goes on. It is never somewhere else on the next frame:
// caught in the air it drops to the nearest ledge.
import { frame, type Look, type Pose } from './draw';
import {
  clearOfStop,
  DEEP,
  type Ledge,
  layerOf,
  near,
  type Platform,
  type Point,
  type World,
} from './world';

const WALK = 40; // px a second, at size 1
const RIDE_MS = 120;

export const place = (p: Point) => `translate(${p.x}px,${p.y}px)`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const span = (value: number, lo: number, hi: number) => (value - lo) / (hi - lo || 1);
/** What is thrown up slows down by the square of the time, and falls by it: these two curves, exactly. */
const RISING = 'cubic-bezier(0.33, 0.67, 0.67, 1)';
const FALLING = 'cubic-bezier(0.33, 0, 0.67, 0.33)';
const UP = (high: number): Keyframe[] => [
  { transform: 'translateY(0)', easing: RISING },
  { transform: `translateY(${-high}px)`, easing: FALLING },
  { transform: 'translateY(0)' },
];

/** A jump from one point to another, with its top at the height `top`: one curve all the way. */
export function arc(from: Point, to: Point, top: number, steps = 14): Point[] {
  const [up, down] = [Math.max(0, from.y - top), Math.max(0, to.y - top)];
  // The same weight on the way up and down says when it is at the top.
  const half = Math.sqrt(up) / (Math.sqrt(up) + Math.sqrt(down) || 1);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const y =
      t < half
        ? top + up * ((half - t) / half) ** 2
        : top + down * ((t - half) / (1 - half || 1)) ** 2;
    return { x: from.x + (to.x - from.x) * t, y };
  });
}

/** Out of sight before the paper of Last 10 starts to rise (figures.css has the same time). */
export const DUCK_MS = 90;
const POP_MS = 220;
const DROP_MS = 180;
const PEEP_MS = 320;
/**
 * Only what is over the edge of its ledge shows. Set on the element and never animated: while an animation
 * of it runs, Chrome cuts a box of no size, as this one is, some 20 px too low, over the station's name.
 */
const OVER = `inset(-90px -60px ${DEEP}px -60px)`;
/** One that peeks shows this much of the drawing's 38: its eyes, and its hands on the edge. */
const EYES = 13;

/** Off the ground by `high`: how much of the shadow is left. It is smaller, and fainter, the higher. */
const shade = (high: number) => Math.max(0, 1 - high / 60);

/** The shadow under one that jumps along `path`: on the ledge it leaves, then on the one it comes to. */
export function shadows(path: readonly Point[], from: Ledge | null, to: Ledge | null): Keyframe[] {
  const half = path.length / 2;
  const level = from !== null && to !== null && Math.abs(from.y - to.y) < 1;
  return path.map((p, i) => {
    const ledge = i < half ? from : to;
    const high = ledge ? ledge.y - p.y : 0;
    // Past the end of the ledge, or below it, there is nothing there to cast on. And it never slides
    // from one height to another: it is out in the middle.
    const on =
      ledge &&
      high >= -1 &&
      p.x >= ledge.x1 - 8 &&
      p.x <= ledge.x2 + 8 &&
      (level || Math.abs(i + 0.5 - half) > 1);
    const left = on ? shade(high) : 0;
    return { transform: `translateY(${high}px) scale(${0.5 + left / 2})`, opacity: left };
  });
}

export interface ActorOptions extends Look {
  size: number;
  /** How far along its platform it starts, 0 to 1. */
  at?: number;
}

/** How far down a key gives under a landing: one at rest, and the one that is latched 12 px down
    already (`--latch-y`, theme/parts.css) and stops 2 px short of its own foot, whichever key it is. And for how long. */
const GIVE = '3px';
const GIVE_LATCHED = 'calc(var(--d) - 2px)';
const GIVE_MS = 130;

/**
 * The key gives under it: how a key looks when it is down, and no press. The key of the station that
 * plays is down already, further than that, so it goes a little deeper and never comes up for it.
 */
export function give(key: HTMLElement): void {
  if (key.dataset.pressed || key.style.getPropertyValue('--latch-y')) return;
  if (key.dataset.latched === 'true') key.style.setProperty('--latch-y', GIVE_LATCHED);
  else {
    key.style.setProperty('--press-y', GIVE);
    key.dataset.pressed = 'true';
  }
  // Not one of its own timers: the key comes up whatever happens to the creature.
  setTimeout(() => {
    delete key.dataset.pressed;
    key.style.removeProperty('--press-y');
    key.style.removeProperty('--latch-y');
  }, GIVE_MS);
}

export class Actor {
  readonly el = document.createElement('div');
  private readonly follow = document.createElement('div');
  private readonly body = document.createElement('div');
  private readonly shadow = document.createElement('div');
  private readonly svg: SVGSVGElement;
  private readonly drawn = new Map<Pose, SVGGElement>();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private gone = false;
  private dir = 1;
  readonly size: number;
  plat: Platform;
  /** How far along the platform, 0 to 1. */
  t: number;
  /** Lands without falling over. */
  graceful = false;
  /** Off its ledge, in the middle of a move: not to be put back on it until it settles. */
  moving = false;
  /** On its way from one ledge to another. */
  crossing = false;
  now: Pose = 'stand';
  private xy: Point = { x: 0, y: 0 };
  /** Coming down, or up again: neither is broken off by a `halt`. */
  private arriving: Animation[] = [];
  private arrivesAt = 0;
  /** Gliding along with its ledge: not broken off either. */
  private riding: Animation | undefined;
  private stepsOut: ReturnType<typeof setTimeout> | undefined;
  /** Behind its ledge. */
  private ducked = false;
  /** What it gets on with when left alone. */
  job: (() => void) | undefined;

  constructor(
    readonly world: World,
    plat: Platform,
    private readonly options: ActorOptions,
  ) {
    this.size = options.size;
    this.plat = plat;
    this.t = options.at ?? Math.random();
    this.el.className = 'fig';
    this.follow.className = 'fig-follow';
    this.shadow.className = 'fig-shadow';
    this.body.className = 'fig-body';
    this.body.innerHTML = '<svg width="30" height="40" viewBox="0 0 30 40"></svg>';
    this.svg = this.body.firstElementChild as SVGSVGElement;
    // The size is the drawing's and the movement the box's: a browser cannot run an animation of
    // `transform` by itself on an element that has a `scale` of its own too.
    this.svg.style.scale = String(this.size);
    // Over the feet and not under them: the shade is on their cream edge too, and so they stand in it.
    this.shadow.style.width = `${Math.round(20 * this.size)}px`;
    this.follow.append(this.body);
    this.el.append(this.follow, this.shadow);
    this.pose('stand');
    this.stick();
  }

  wait(ms: number) {
    return new Promise<void>((done) => {
      if (!this.gone) this.timers.push(setTimeout(done, ms));
    });
  }

  /** Forget what was planned, and stand on a ledge: its own, or the nearest when it is in the air. */
  halt(within = DROP_MS) {
    const drawn = this.moving ? this.drawnAt() : null;
    // A hop, a sway, a stretch: the body goes on from there, too.
    const swung = this.ducked ? 'none' : (getComputedStyle(this.body).transform ?? 'none');
    const busy = this.arriving.length > 0;
    this.stop(this.arriving);
    if (drawn) this.drop(drawn, within);
    if (!busy && swung !== 'none' && swung !== '') {
      this.body.animate?.([{ transform: swung }, { transform: 'none' }], {
        duration: 120,
        easing: 'ease-out',
      });
    }
  }

  private stop(but: readonly Animation[] = []) {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    this.moving = false;
    this.crossing = false;
    for (const animation of this.el.getAnimations?.({ subtree: true }) ?? [])
      if (!but.includes(animation) && animation !== this.riding) animation.cancel();
  }

  /** How long until it has landed, or is up again: what it does next waits for that. */
  get arrival(): number {
    return Math.max(0, this.arrivesAt - Date.now());
  }

  private arrives(ms: number, ...by: (Animation | undefined)[]) {
    const mine = by.filter((a) => a !== undefined);
    this.arriving = mine;
    this.arrivesAt = Date.now() + ms;
    // Kept only for as long as they run.
    void Promise.all(mine.map((a) => a.finished)).then(
      () => {
        if (this.arriving === mine) this.arriving = [];
      },
      () => {},
    );
  }

  /** Where the browser has it at this moment, in window pixels. */
  private drawnAt(): Point | null {
    if (!this.el.getAnimations || !this.el.isConnected) return null;
    const r = this.el.getBoundingClientRect();
    return { x: r.left, y: r.top };
  }

  /** From the air down to the nearest ledge, and never across Stop. */
  private drop(from: Point, within: number) {
    let best: { plat: Platform; t: number; to: Point; cost: number } | null = null;
    for (const plat of this.world.platforms()) {
      const r = plat.look();
      if (!r) continue;
      const to = { x: clamp(from.x, r.x1, r.x2), y: r.y };
      const down = to.y - from.y;
      // It falls: a ledge over it is a last resort, unless its feet are all but on it.
      const cost = Math.abs(to.x - from.x) + (down > -4 ? Math.abs(down) : -down * 4);
      if ((best && cost >= best.cost) || !clearOfStop(from, to)) continue;
      best = { plat, t: clamp(span(to.x, r.x1, r.x2), 0, 1), to, cost };
    }
    if (!best) return;
    this.plat = best.plat;
    this.t = best.t;
    this.stick();
    const far = Math.hypot(best.to.x - from.x, best.to.y - from.y);
    if (far < 2) return;
    const ms = Math.min(within, 60 + far);
    const host = (this.el.parentElement as HTMLElement).getBoundingClientRect();
    const there = { transform: place({ x: from.x - host.left, y: from.y - host.top }) };
    this.arrives(
      ms,
      this.el.animate?.([there, { transform: place(this.xy) }], { duration: ms, easing: FALLING }),
      this.shadow.animate?.([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, {}], { duration: ms }),
    );
  }

  /** Down behind its ledge, wherever it was, and there it stays until it pops up. */
  duck() {
    if (this.ducked) return;
    const now = getComputedStyle(this.body).transform || 'none';
    if (this.arriving.length) this.moving = true; // still coming down: from there
    this.arriving = [];
    this.halt(DUCK_MS);
    this.ducked = true;
    const timing = { duration: DUCK_MS, easing: 'ease-in', fill: 'forwards' as const };
    this.body.animate?.([{ transform: now }, { transform: this.sunk }], timing);
    this.behind();
    this.shadow.animate?.([{}, { opacity: 0 }], timing);
  }

  /** Up over the edge, and out onto it. */
  popUp() {
    this.stop();
    this.ducked = false;
    const timing = { duration: POP_MS };
    this.behind(POP_MS * 0.7);
    this.arrives(
      POP_MS,
      this.body.animate?.([{ transform: this.sunk }, { transform: 'none' }], {
        ...timing,
        easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)',
      }),
      // It has none until it stands there.
      this.shadow.animate?.([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, {}], timing),
    );
  }

  /** Up as far as its eyes, with its hands on the edge, and there it holds on until it ducks. */
  peep() {
    this.stop();
    this.ducked = false;
    this.pose('peek');
    this.shade(false);
    this.behind();
    const held = `translateY(${Math.round((38 - EYES) * this.size - DEEP)}px)`;
    this.follow.style.transform = held;
    const rise = Math.ceil(24 * this.size);
    this.arrives(
      PEEP_MS,
      this.body.animate?.([{ transform: `translateY(${rise}px)` }, { transform: 'none' }], {
        duration: PEEP_MS,
        easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)',
      }),
    );
  }

  /** Its shadow on the ledge, or none: it hangs, sits or climbs. */
  private shade(on: boolean) {
    this.shadow.style.opacity = on ? '' : '0';
  }

  /** Behind its ledge, for good or for so many ms, whatever becomes of its plans meanwhile. */
  private behind(ms?: number) {
    this.inFront();
    this.el.style.clipPath = OVER;
    if (ms) this.stepsOut = setTimeout(() => this.inFront(), ms);
  }

  private inFront() {
    clearTimeout(this.stepsOut);
    this.el.style.clipPath = '';
  }

  private get sunk() {
    return `translateY(${Math.ceil(46 * this.size)}px)`;
  }

  remove() {
    this.stop();
    this.inFront();
    this.gone = true;
    this.el.remove();
  }

  pose(name: Pose) {
    let group = this.drawn.get(name);
    if (!group) {
      this.svg.insertAdjacentHTML('beforeend', frame(name, this.options));
      group = this.svg.lastElementChild as SVGGElement;
      this.drawn.set(name, group);
    }
    for (const [other, g] of this.drawn) g.style.opacity = other === name ? '1' : '0';
    this.now = name;
    this.el.dataset.pose = name;
  }

  face(dx: number) {
    this.dir = dx < 0 ? -1 : 1;
    this.svg.style.scale = `${this.dir * this.size} ${this.size}`;
  }

  /** Eyes first: they slide towards whatever is at `x`. */
  look(x: number) {
    const d = x - this.el.getBoundingClientRect().left;
    this.face(d);
    this.eyes(Math.abs(d) > 20 ? 1.3 : 0);
  }

  eyes(aside: number) {
    for (const g of this.svg.querySelectorAll('.fig-eyes')) {
      g.setAttribute('transform', `translate(${aside} 0)`);
    }
  }

  /** Where `t` along a platform is, in window pixels. */
  spot(plat = this.plat, t = this.t): Point | null {
    const r = plat.look();
    return r ? { x: r.x1 + (r.x2 - r.x1) * t, y: r.y } : null;
  }

  /** Behind its ledge, and waiting to come up. */
  get down(): boolean {
    return this.ducked;
  }

  /** On a ledge that scrolls. */
  get rides(): boolean {
    return layerOf(this.plat) !== 'front';
  }

  /** Where it stands, in sight or gone with its key, in window pixels. */
  private stands(): Point | null {
    const r = this.plat.lies();
    return r ? { x: r.x1 + (r.x2 - r.x1) * this.t, y: r.y } : null;
  }

  /** Where it is drawn now, in window pixels. */
  get here(): Point {
    const host = (this.el.parentElement ?? this.world.host('front')).getBoundingClientRect();
    return { x: this.xy.x + host.left, y: this.xy.y + host.top };
  }

  private put(host: HTMLElement, at: Point) {
    if (this.el.parentNode !== host) host.append(this.el);
    const box = host.getBoundingClientRect();
    this.xy = { x: at.x - box.left, y: at.y - box.top };
    this.el.style.top = '';
    const moved = place(this.xy);
    if (this.el.style.transform !== moved) this.el.style.transform = moved;
  }

  /** Onto its ledge, or out of sight when the ledge is. */
  stick() {
    const at = this.stands();
    this.el.style.opacity = at ? '' : '0';
    const host = this.world.host(layerOf(this.plat));
    if (at) this.put(host, at);
    else if (!this.el.parentNode) host.append(this.el);
    this.tappable(at !== null);
  }

  /** On its ledge on this very frame, also in the middle of a walk along it: a key goes down with it. */
  keepOn() {
    if (!this.moving) return this.stick();
    const r = this.crossing ? null : this.plat.lies();
    const host = this.el.parentElement;
    if (!r || !host) return;
    this.el.style.top = `${r.y - host.getBoundingClientRect().top - this.xy.y}px`;
  }

  /** Along with a ledge that moves. It is looked at a few times a second, so it glides from look to look. */
  ride(): boolean {
    const [was, host] = [this.xy, this.el.parentNode];
    this.stick();
    const far = Math.hypot(this.xy.x - was.x, this.xy.y - was.y);
    // Further than a key goes, it is another place, and not a ride there.
    if (far < 1 || far > 20 || host !== this.el.parentNode || this.arriving.length) return false;
    if (this.world.still) return false;
    // What is left of the way, on top of where it stands: the ledge may still be moving.
    const left = place({ x: was.x - this.xy.x, y: was.y - this.xy.y });
    this.riding = this.el.animate?.([{ transform: left }, { transform: place({ x: 0, y: 0 }) }], {
      duration: RIDE_MS,
      easing: 'ease-out',
      composite: 'add',
    });
    return true;
  }

  /** Down where it is, if anybody sees it there, and up on another ledge. */
  async turnUp(plat: Platform, t: number) {
    if (!this.world.still && this.inSight()) {
      this.duck();
      await this.wait(DUCK_MS);
    }
    this.plat = plat;
    this.t = t;
    this.getUp();
    this.stick();
    if (this.world.still) return;
    this.popUp();
    await this.wait(this.arrival);
  }

  /** Some of it shows: it may stand on a key that is half out of the tray. */
  private inSight(): boolean {
    const { y } = this.here;
    const tray = document.querySelector('.keys-grid')?.getBoundingClientRect();
    if (layerOf(this.plat) === 'front' || !tray) return this.el.style.opacity !== '0';
    return y > tray.top + 2 && y - 40 * this.size < tray.bottom;
  }

  private tappable(on: boolean) {
    this.el.toggleAttribute('data-tap', on);
  }

  /** Travels to a window point, in a jump as high as `via`, in its own layer or the one given. */
  async glide(
    to: Point,
    ms: number,
    {
      via,
      onto,
      host,
      easing = 'linear',
    }: { via?: Point; onto?: Ledge | null; host?: HTMLElement; easing?: string } = {},
  ) {
    const into = host ?? (this.el.parentElement as HTMLElement);
    if (into !== this.el.parentNode) this.put(into, this.here);
    const box = into.getBoundingClientRect();
    const at = (p: Point) => ({ transform: place({ x: p.x - box.left, y: p.y - box.top }) });
    const from = { transform: place(this.xy) };
    const start = { x: this.xy.x + box.left, y: this.xy.y + box.top };
    const path = via ? arc(start, to, via.y) : null;
    const frames = path ? path.map(at) : [from, at(to)];
    const under =
      path &&
      this.shadow.animate?.(shadows(path, this.plat.look(), onto ?? null), {
        duration: ms,
        fill: 'forwards',
      });
    this.moving = true;
    this.tappable(false);
    const animation = this.el.animate?.(frames, { duration: ms, easing, fill: 'forwards' });
    await this.wait(ms);
    this.put(into, to);
    animation?.cancel();
    under?.cancel();
  }

  /** The move is over: on its ledge again. */
  settle() {
    this.moving = false;
    this.crossing = false;
    this.stick();
  }

  wiggle(frames: Keyframe[], ms: number, extra: KeyframeAnimationOptions = {}) {
    if (this.world.still) return;
    this.body.animate?.(frames, { duration: ms, easing: 'ease-in-out', ...extra });
  }

  /** Stands or sits there for a while: it breathes, and now and then it blinks. */
  async idle(ms: number) {
    const breaths = Math.max(1, Math.round(ms / 1500));
    this.wiggle(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.02,.97)' }, { transform: 'scale(1)' }],
      ms / breaths,
      { iterations: breaths },
    );
    const first = ms * (0.2 + Math.random() * 0.4);
    await this.wait(first);
    this.blink();
    await this.wait(ms - first);
  }

  blink() {
    if (this.world.still) return;
    this.drawn
      .get(this.now)
      ?.querySelector('.fig-eyes')
      ?.animate?.([{ scale: '1 1' }, { scale: '1 0.1' }, { scale: '1 1' }], { duration: 160 });
  }

  async walk(t: number, pace = 1) {
    const to = this.spot(this.plat, t);
    const from = this.spot();
    if (!to || !from) return;
    const far = Math.abs(to.x - from.x);
    if (far < 3) return;
    this.face(to.x - from.x);
    let step = 0;
    const beat = setInterval(() => this.pose(++step % 2 ? 'walk1' : 'walk2'), 170 / pace);
    this.timers.push(beat);
    await this.glide(to, Math.max(180, (far / (WALK * pace)) * 1000));
    clearInterval(beat);
    this.t = t;
    this.pose('stand');
    this.settle();
  }

  async land() {
    this.shade(true);
    this.pose('crouch');
    this.wiggle([{ transform: 'scale(1.14,.8)' }, { transform: 'scale(1)' }], 180);
    const key = this.plat.key;
    if (key) give(key);
    await this.wait(170);
    this.pose('stand');
    this.settle();
    if (!this.graceful && Math.random() < 0.14) await this.tumble();
  }

  async tumble() {
    this.pose('plonk');
    this.wiggle(
      [{ transform: 'rotate(-14deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(0)' }],
      420,
    );
    await this.wait(850);
    this.pose('crouch');
    await this.wait(180);
    this.pose('stand');
  }

  async hop(high = 18) {
    this.pose('crouch');
    await this.wait(140);
    this.pose('up');
    this.wiggle(UP(high), 420, { easing: 'linear' });
    const left = shade(high);
    this.shadow.animate?.(
      [
        { transform: 'scale(1)', opacity: 1, easing: RISING },
        { transform: `scale(${0.5 + left / 2})`, opacity: left, easing: FALLING },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 420 },
    );
    await this.wait(420);
    await this.land();
  }

  /** To another platform: a jump, a climb (a tall way up) or a drop. */
  async cross(next: Platform, t: number) {
    const from = this.spot();
    const to = this.spot(next, t);
    if (!from || !to || !clearOfStop(from, to)) return;
    this.crossing = true;
    this.face(to.x - from.x || this.dir);
    const rise = from.y - to.y;
    const front = this.world.host('front');
    if (rise > 60) {
      // Jump for the edge, hang there, pull up.
      this.pose('crouch');
      await this.wait(180);
      this.pose('up');
      this.shade(false);
      // Its hands are 37 up from its feet, and hold on to the edge.
      await this.glide({ x: to.x, y: to.y - DEEP + 37 * this.size }, 380, {
        host: front,
        easing: 'ease-out',
      });
      this.pose('hang');
      this.wiggle(
        [{ transform: 'rotate(-9deg)' }, { transform: 'rotate(9deg)' }, { transform: 'rotate(0)' }],
        620,
      );
      await this.wait(620);
      await this.glide(to, 420, { easing: 'ease-in-out' });
      this.plat = next;
      this.t = t;
    } else {
      this.pose('crouch');
      await this.wait(150);
      this.pose(rise < -60 ? 'star' : 'up');
      const top = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 18 };
      await this.glide(to, 420 + Math.abs(rise), {
        via: top,
        onto: next.look(),
        host: front,
      });
      this.plat = next;
      this.t = t;
    }
    await this.land();
  }

  /** Goes to a platform, move by move. False when there is no way there. */
  async travel(goal: string): Promise<boolean> {
    for (let tries = 0; tries < 9 && this.plat.id !== goal; tries++) {
      const all = this.world.platforms();
      const start = all.find((p) => p.id === this.plat.id) ?? this.plat;
      const from = new Map<string, Platform | null>([[start.id, null]]);
      const queue = [start];
      while (queue.length && !from.has(goal)) {
        const a = queue.shift() as Platform;
        for (const b of all) {
          if (from.has(b.id) || !near(a, b, 1)) continue;
          from.set(b.id, a);
          queue.push(b);
        }
      }
      let next = all.find((p) => p.id === goal);
      if (!from.has(goal) || !next) return false;
      for (let back = from.get(next.id); back && back.id !== start.id; back = from.get(next.id)) {
        next = back;
      }
      const at = this.spot();
      const here = this.plat.look();
      const there = next.look();
      if (!at || !here || !there) return false;
      const x = clamp(at.x, there.x1, there.x2);
      await this.walk(clamp(span(x, here.x1, here.x2), 0, 1));
      await this.cross(next, clamp(span(x, there.x1, there.x2), 0.1, 0.9));
    }
    return this.plat.id === goal;
  }

  /** Sits down on the edge, with its legs over the front. */
  sit() {
    this.pose('sit');
    this.shade(false);
    this.follow.style.transform = `translateY(${Math.round(8 * this.size) - DEEP + 2}px)`;
  }

  getUp() {
    this.follow.style.transform = '';
    this.inFront();
    this.shade(true);
    this.pose('stand');
  }
}
