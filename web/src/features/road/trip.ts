// The bike's sums: diving in, riding, coasting and coming back up (#437). It draws nothing and asks the
// time of nobody: `step(now)` moves everything on, and says when it wants to be asked again.
import { FEEL, MILE } from './feel';
import { inReach, nearest } from './near';
import type { Place, Spot } from './places';

/** The country's own box, in kilometres. */
export const COUNTRY = { x: 2301, y: 1454, wide: 4602, high: 2908 } as const;

export interface View extends Spot {
  /** Pixels to a kilometre. */
  z: number;
}

/** Is there land within this many kilometres? The nearest of it, or null. */
export type LandBy = (x: number, y: number, most: number) => Spot | null;

/** When `step` wants to be called again: at the next frame, in so many milliseconds, or not at all. */
export type Next = 'frame' | number | null;

interface Finger {
  id: number;
  x: number;
  y: number;
  /** Where the lean is measured from. */
  ox: number;
  oy: number;
  at: number;
  /** It has just touched the country and the land is still rising to meet it. */
  landing: boolean;
  /** It has pulled the bike, so letting go is no tap. */
  leaned: boolean;
  /** The bike stood here when the finger came. */
  far: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => t * t * (3 - 2 * t);
/** The way from one angle to another, the short way round. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How far the pedals turn (radians) for each kilometre, and where they may start again from nought. */
const PEDAL = 0.055;
const TURNS = Math.PI * 20;

export class Trip {
  bike = {
    x: 0,
    y: 0,
    turn: -0.9,
    vx: 0,
    vy: 0,
    speed: 0,
    /** Which side of it we see: 1 looks right, -1 left. */
    face: 1 as 1 | -1,
    /** How far round its pedals are. */
    pedal: 0,
  };
  /** 0 is the whole country, 1 is close up: all the camera does comes from this one number and the bike. */
  depth = 0;
  room = { wide: 390, high: 500 };
  places: readonly Place[] = [];
  /** Nothing coasts, jumps or eases (the listener asked for less motion). */
  still = false;
  /** How far the last jump has come: where from, and since when. */
  hop: { x: number; y: number; at: number } | null = null;
  /** Everyone in reach, whoever has the big key first. */
  here: Place[] = [];
  private glide: { from: number; to: number; at: number; ms: number } | null = null;
  private finger: Finger | null = null;
  private keys = new Set<string>();
  /** A place the bike rides to by itself. */
  private bound: { to: Place; stuck: number } | null = null;
  private quiet = 0;
  private last = 0;
  private landBy: LandBy;

  constructor(at: Spot, landBy: LandBy) {
    this.landBy = landBy;
    Object.assign(this.bike, at);
  }

  // ---- the camera

  /** As much country as a phone shows across, whatever the window: a wide one sees further. */
  private get base(): number {
    return clamp(Math.min(this.room.wide, this.room.high * 1.2), 260, 560);
  }
  get nearZ(): number {
    return this.base / (FEEL.across * MILE);
  }
  get farZ(): number {
    return Math.min(this.room.wide / (COUNTRY.wide * 1.03), this.room.high / (COUNTRY.high * 1.1));
  }
  get mid(): Spot {
    return { x: this.room.wide / 2, y: this.room.high / 2 };
  }
  get down(): boolean {
    return this.depth > 0.5;
  }
  view(): View {
    const [zf, zn] = [this.farZ, this.nearZ];
    const z = zf * (zn / zf) ** this.depth;
    // So that the place under the bike stays put on the way, as it does when you lean in to look.
    const k = (1 / zf - 1 / z) / (1 / zf - 1 / zn);
    return {
      x: COUNTRY.x + (this.bike.x - COUNTRY.x) * k,
      y: COUNTRY.y + (this.bike.y - COUNTRY.y) * k,
      z,
    };
  }
  onScreen(p: Spot, v = this.view()): Spot {
    return { x: (p.x - v.x) * v.z + this.mid.x, y: (p.y - v.y) * v.z + this.mid.y };
  }
  private onLand(x: number, y: number): Spot {
    const v = this.view();
    return { x: v.x + (x - this.mid.x) / v.z, y: v.y + (y - this.mid.y) / v.z };
  }

  // ---- the land

  /** Better land has come: the bike may stand further out than it allows. */
  setLand(landBy: LandBy): void {
    this.landBy = landBy;
    if (!landBy(this.bike.x, this.bike.y, FEEL.offshore * MILE)) this.put(this.bike, false);
  }

  /** Puts the bike on the nearest land to a place. */
  put(at: Spot, jumps = true, now = this.last): void {
    const [x, y] = [clamp(at.x, 0, COUNTRY.wide), clamp(at.y, 0, COUNTRY.high)];
    this.hop = jumps && !this.still ? { x: this.bike.x, y: this.bike.y, at: now } : null;
    Object.assign(this.bike, this.landBy(x, y, 3000) ?? {}, { vx: 0, vy: 0, speed: 0 });
  }

  /** Bays can be crossed. Far out there is nothing to hear, so the bike slides along the coast. */
  private roll(dx: number, dy: number): boolean {
    // Asked twice in one instant (a touch between two frames), it has nowhere to go, which is not the sea.
    if (!dx && !dy) return true;
    const { bike } = this;
    for (const [mx, my] of [
      [dx, dy],
      [dx, 0],
      [0, dy],
    ] as const) {
      const [x, y] = [clamp(bike.x + mx, 0, COUNTRY.wide), clamp(bike.y + my, 0, COUNTRY.high)];
      if ((mx || my) && this.landBy(x, y, FEEL.offshore * MILE)) {
        bike.x = x;
        bike.y = y;
        return true;
      }
    }
    return false;
  }

  // ---- down and up

  private go(to: number, ms: number, now: number): void {
    if (this.glide ? this.glide.to === to : this.depth === to) return;
    this.quiet = now;
    if (this.still) {
      this.depth = to;
      this.glide = null;
      return;
    }
    // Turned round on the way, it takes only as long as the way back.
    const part = Math.max(0.28, Math.abs(to - this.depth));
    this.glide = { from: this.depth, to, at: now, ms: ms * part };
  }
  dive(now: number): void {
    this.go(1, FEEL.dive, now);
  }
  /** Back up to the whole country. False when it is there already, or on its way. */
  rise(now: number): boolean {
    this.bound = null;
    this.finger = null;
    this.keys.clear();
    if (this.glide ? this.glide.to === 0 : this.depth === 0) return false;
    this.bike.vx = this.bike.vy = this.bike.speed = 0;
    this.go(0, FEEL.rise, now);
    return true;
  }

  // ---- the finger, the keys, and the bike by itself

  touch(id: number, x: number, y: number, now: number): void {
    if (this.finger) return;
    this.bound = null;
    this.keys.clear();
    const far = this.depth < 0.5;
    if (far) {
      const to = this.meant(x, y);
      if (to) this.put(to, true, now);
    }
    this.finger = { id, x, y, ox: x, oy: y, at: now, landing: far, leaned: false, far };
    this.dive(now);
  }

  /** On the whole country a touch on a face means its city, and one on the bike means here. */
  private meant(x: number, y: number): Spot | null {
    const v = this.view();
    const off = (p: Spot) => {
      const at = this.onScreen(p, v);
      return Math.hypot(at.x - x, at.y - y);
    };
    if (off(this.bike) < 26) return null;
    const s = this.places.reduce<Place | null>((a, b) => (a && off(a) <= off(b) ? a : b), null);
    // Beside the mast, not on it.
    return s && off(s) < 16 ? { x: s.x + 5, y: s.y + 8 } : this.onLand(x, y);
  }

  move(id: number, x: number, y: number): void {
    if (this.finger?.id !== id) return;
    this.finger.x = x;
    this.finger.y = y;
  }

  /** The finger has gone. Where it was, if that was a tap close up: on a face, it means "go there". */
  letGo(id: number, now: number): Spot | null {
    const f = this.finger;
    if (f?.id !== id) return null;
    this.finger = null;
    this.quiet = now;
    return !f.leaned && !f.far && now - f.at < FEEL.tap ? { x: f.x, y: f.y } : null;
  }

  press(key: string, now: number): void {
    if (this.finger) return;
    this.bound = null;
    this.keys.add(key);
    this.dive(now);
  }
  release(key: string, now: number): void {
    if (this.keys.delete(key)) this.quiet = now;
  }
  releaseAll(): void {
    this.keys.clear();
    this.finger = null;
  }

  /** Rides to a station by itself: for whoever cannot drag, and where there is nobody to hear. */
  rideTo(to: Place, now: number): void {
    this.releaseAll();
    this.dive(now);
    if (this.still) this.put({ x: to.x + 5, y: to.y + 8 }, false, now);
    else this.bound = { to, stuck: 0 };
  }

  /** The way the bike is asked to go, as pixels a second. */
  private asked(): [number, number] {
    const top = FEEL.top * (this.base / 427);
    const f = this.finger;
    if (f) {
      if (f.landing) return [0, 0];
      const [dx, dy] = [f.x - f.ox, f.y - f.oy];
      const d = Math.hypot(dx, dy);
      const v = top * clamp((d - FEEL.rest) / FEEL.lean, 0, 1) ** 1.25;
      // The place it is measured from comes along, so that turning back is quick.
      const most = FEEL.rest + FEEL.lean;
      if (d > most) {
        f.ox = f.x - (dx / d) * most;
        f.oy = f.y - (dy / d) * most;
      }
      if (!v) return [0, 0];
      f.leaned = true;
      return [(dx / d) * v, (dy / d) * v];
    }
    if (this.keys.size) {
      const on = (key: string) => (this.keys.has(key) ? 1 : 0);
      const dx = on('ArrowRight') - on('ArrowLeft');
      const dy = on('ArrowDown') - on('ArrowUp');
      const d = Math.hypot(dx, dy);
      return d ? [(dx / d) * top * 0.6, (dy / d) * top * 0.6] : [0, 0];
    }
    if (this.bound) {
      const { to } = this.bound;
      const [dx, dy] = [to.x + 5 - this.bike.x, to.y + 8 - this.bike.y];
      const d = Math.hypot(dx, dy) * this.nearZ;
      if (d < 4) {
        this.bound = null;
        return [0, 0];
      }
      const v = Math.min(top, d * 5);
      return [(dx / Math.hypot(dx, dy)) * v, (dy / Math.hypot(dx, dy)) * v];
    }
    return [0, 0];
  }

  private ride(dt: number, now: number): void {
    const { bike } = this;
    const [tx, ty] = this.asked();
    const held = tx !== 0 || ty !== 0;
    if (this.still && !held) bike.vx = bike.vy = 0;
    const slow = Math.exp(-dt / (held ? FEEL.weight : FEEL.brake));
    bike.vx = tx + (bike.vx - tx) * slow;
    bike.vy = ty + (bike.vy - ty) * slow;
    const v = Math.hypot(bike.vx, bike.vy);
    bike.speed = v / (FEEL.top * (this.base / 427));
    if (v < 2) {
      bike.vx = bike.vy = bike.speed = 0;
      return;
    }
    const km = (v * dt) / this.nearZ;
    const before = { x: bike.x, y: bike.y };
    const way = Math.atan2(bike.vy, bike.vx);
    if (!this.roll((bike.vx / v) * km, (bike.vy / v) * km)) {
      // Up against the sea: what speed it had is gone, not kept for later.
      bike.vx = bike.vy = bike.speed = 0;
    }
    bike.turn += turnTo(bike.turn, way) * (1 - Math.exp(-dt / 0.07));
    // Going nearly straight up or down, it keeps the side it has.
    const across = Math.cos(way);
    if (Math.abs(across) > 0.2) bike.face = across > 0 ? 1 : -1;
    if (!this.still)
      bike.pedal = (bike.pedal + Math.hypot(bike.x - before.x, bike.y - before.y) * PEDAL) % TURNS;
    // Riding itself, it may run up against the sea: then it jumps the bay.
    if (this.bound && Math.hypot(bike.x - before.x, bike.y - before.y) < km * 0.35) {
      this.bound.stuck += dt;
      if (this.bound.stuck > 0.4) {
        const { to } = this.bound;
        this.bound = null;
        this.put({ x: to.x + 5, y: to.y + 8 }, true, now);
      }
    }
  }

  /** Moves everything on to `now`. */
  step(now: number): Next {
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    const { glide } = this;
    if (glide) {
      const t = clamp((now - glide.at) / glide.ms, 0, 1);
      this.depth = t === 1 ? glide.to : glide.from + (glide.to - glide.from) * ease(t);
      if (t === 1) this.glide = null;
      // The stay is counted from when it is down, or a short tap would hardly see the road.
      this.quiet = now;
    }
    if (this.hop && now - this.hop.at >= FEEL.hop) this.hop = null;
    const f = this.finger;
    if (f?.landing && !this.hop && this.depth > 0.9) {
      f.landing = false;
      f.ox = f.x - clamp(f.x - f.ox, -30, 30);
      f.oy = f.y - clamp(f.y - f.oy, -30, 30);
    }
    this.ride(dt, now);
    this.here = inReach(this.places, this.bike, this.here[0]?.slot ?? null);

    if (this.bike.speed || this.bound || this.keys.size) this.quiet = now;
    if (this.glide || this.hop || this.bike.speed || this.bound || this.keys.size) return 'frame';
    if (this.finger) {
      // Resting: the next move of the finger asks again. A lean that has just begun does not wait.
      return this.finger.landing || this.asked().some(Boolean) ? 'frame' : null;
    }
    if (this.depth === 0) return null;
    const left = this.quiet + FEEL.linger - now;
    if (left > 0) return left;
    this.go(0, FEEL.rise, now);
    return this.glide ? 'frame' : null;
  }

  /** The nearest station, near enough to hear or not. */
  get next(): Place | null {
    return nearest(this.places, this.bike);
  }
}
