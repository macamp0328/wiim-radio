// The bike's sums: diving in, riding, coasting and coming back up (#437). It draws nothing and asks the
// time of nobody: `step(now)` moves everything on, and says when it wants to be asked again.
import { FEEL, MILE } from './feel';
import { far, inReach, nearest } from './near';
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
  /** It has just touched the whole country, and the land is still rising to meet it. */
  landing: boolean;
  /** It has pulled the bike, so letting go is no tap. */
  leaned: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => t * t * (3 - 2 * t);
/** The way from one angle to another, the short way round. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How far the pedals turn (radians) for each kilometre, and where they may start again from nought. */
const PEDAL = 0.055;
const TURNS = Math.PI * 20;
/**
 * On a long way by itself the bike sees as far ahead as this many times a phone's width to where it goes, so
 * it starts high over the country and comes down as it nears. Its speed on the glass is the same as ever:
 * New York to Seattle takes about 5 seconds, where close up all the way it would be 25.
 */
const AHEAD = 1.2;
/** Seconds the camera takes to get there. */
const LIFT = 0.25;
/** So near (km) to where it has to turn, it turns: about what it covers in a frame, high up. */
const TURN = 45;
/** It plans its way no further than this (km) from land: nearer than it may go, for it cuts a corner. */
const CLOSE = 25;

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
  /** Somebody has ridden it: from now on it stands only where they leave it. */
  touched = false;
  /** How far the last jump over a bay has come: where from, and since when. */
  hop: { x: number; y: number; at: number } | null = null;
  /** Everyone in reach, whoever has the big key first. */
  here: Place[] = [];
  private glide: { from: number; to: number; at: number; ms: number } | null = null;
  private finger: Finger | null = null;
  private keys = new Set<string>();
  /**
   * A place the bike rides to by itself. `via`: where it turns, to go round the water. `high`: a long way,
   * and it is still up over the country.
   */
  private bound: { to: Place; via: Spot | null; stuck: number; high: boolean } | null = null;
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

  /** False when another finger leads already. */
  touch(id: number, x: number, y: number, now: number): boolean {
    if (this.finger) return false;
    this.touched = true;
    this.bound = null;
    this.keys.clear();
    // Wherever it touches, the bike stays where it is: the finger leads it from there.
    const landing = this.depth < 0.5;
    this.finger = { id, x, y, ox: x, oy: y, at: now, landing, leaned: false };
    this.dive(now);
    return true;
  }

  move(id: number, x: number, y: number): void {
    if (this.finger?.id !== id) return;
    this.finger.x = x;
    this.finger.y = y;
  }

  /** The finger has gone. True if that was a tap: on a face, it means "go there". */
  letGo(id: number, now: number): boolean {
    const f = this.finger;
    if (f?.id !== id) return false;
    this.finger = null;
    this.quiet = now;
    const pulled = f.leaned || Math.hypot(f.x - f.ox, f.y - f.oy) > FEEL.rest;
    return !pulled && now - f.at < FEEL.tap;
  }

  press(key: string, now: number): void {
    if (this.finger) return;
    this.touched = true;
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
    this.touched = true;
    if (this.still) {
      this.dive(now);
      this.put({ x: to.x + 5, y: to.y + 8 }, false, now);
      return;
    }
    const via = this.bend(to);
    const high = this.heightFor(this.wayTo(to, via)) < 1;
    this.bound = { to, via, stuck: 0, high };
    if (high) this.glide = null;
    else this.dive(now);
  }

  /** How close up (`depth`) the camera may be with this much of the way (km) still to go. */
  private heightFor(way: number): number {
    const z = (AHEAD * this.base) / Math.max(1, way);
    return clamp(Math.log(z / this.farZ) / Math.log(this.nearZ / this.farZ), 0, 1);
  }
  private wayTo(to: Spot, via: Spot | null): number {
    return via ? far(this.bike, via) + far(via, to) : far(this.bike, to);
  }

  /** Is there land all the way, or a bay it can cross? */
  private clear(a: Spot, b: Spot): boolean {
    const steps = Math.ceil(far(a, b) / 30);
    for (let i = 1; i < steps; i++) {
      const [x, y] = [a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps];
      if (!this.landBy(x, y, CLOSE)) return false;
    }
    return true;
  }
  /** Where to turn on the way, when the Great Lakes or the Gulf lie in it. Null: straight on. */
  private bend(to: Spot): Spot | null {
    const { bike } = this;
    if (this.clear(bike, to)) return null;
    const [dx, dy] = [to.x - bike.x, to.y - bike.y];
    // The least way round first, to either side.
    for (let off = 0.05; off <= 0.8; off += 0.05) {
      for (const along of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        for (const side of [off, -off]) {
          const at = { x: bike.x + dx * along - dy * side, y: bike.y + dy * along + dx * side };
          if (this.landBy(at.x, at.y, 0) && this.clear(bike, at) && this.clear(at, to)) return at;
        }
      }
    }
    return null;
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
      const { to, via } = this.bound;
      if (via) {
        const [dx, dy] = [via.x - this.bike.x, via.y - this.bike.y];
        const d = Math.hypot(dx, dy);
        if (d > TURN) return [(dx / d) * top, (dy / d) * top];
        this.bound.via = null;
      }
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
    // High over the country the same speed on the glass covers more of it.
    const z = this.bound?.high ? this.view().z : this.nearZ;
    const km = (v * dt) / z;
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
      bike.pedal =
        (bike.pedal + Math.hypot(bike.x - before.x, bike.y - before.y) * (z / this.nearZ) * PEDAL) %
        TURNS;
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
    if (this.bound?.high) {
      const to = this.heightFor(this.wayTo(this.bound.to, this.bound.via));
      this.depth += (to - this.depth) * (1 - Math.exp(-dt / LIFT));
      this.bound.high = this.depth < 0.95;
      if (!this.bound.high) this.dive(now);
    }
    this.ride(dt, now);
    // Up there it passes everyone too fast to be heard: the card says where it is going.
    this.here = this.bound?.high ? [] : inReach(this.places, this.bike, this.here[0]?.slot ?? null);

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

  /** The nearest station, near enough to hear or not; on a long way by itself, the one it rides to. */
  get next(): Place | null {
    return this.bound?.high ? this.bound.to : nearest(this.places, this.bike);
  }
}
