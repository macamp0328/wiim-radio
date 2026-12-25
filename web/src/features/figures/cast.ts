// Who does what: two loiterers who walk the ledges, one of the crew who sits on the strip, and the
// asker. Each takes its own Actor; engine.ts says when they come and go.
import { Actor, type Point, place } from './actor';
import type { Row, Spot } from './ledges';

const WALK = 38; // px a second
export const LOITERERS = 2;

const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
const clamp = (x: number, spot: Spot) => Math.min(spot.x2, Math.max(spot.x1, x));
const between = (spot: Spot) => spot.x1 + Math.random() * (spot.x2 - spot.x1);
const nearest = (spots: readonly Spot[], x: number) =>
  spots.reduce((a, b) =>
    Math.abs((b.x1 + b.x2) / 2 - x) < Math.abs((a.x1 + a.x2) / 2 - x) ? b : a,
  );

/** A walker on the tops of the keys, as in a platformer. It has no tap area: a finger goes through. */
export function loiterer(
  layer: HTMLElement,
  rows: readonly Row[],
  start: number,
  live: () => boolean,
  still: boolean,
): Actor | null {
  let row = Math.min(start * (rows.length - 1), rows.length - 1);
  const first = rows[row];
  if (!first) return null;
  let spot = any(first.spots);
  const who = new Actor(layer, { x: between(spot), y: spot.y }, 0.68, still);
  who.el.dataset.role = 'loiterer';
  if (still) {
    if (start) who.sit(true);
    return who;
  }
  let step = 0;
  let walking = false;
  who.every(170, () => walking && who.pose(++step % 2 ? 'walk1' : 'walk2'));
  const at = (p: Point) => ({ transform: place(p) });
  const walk = (x: number, then: () => void) => {
    const to = { x, y: spot.y };
    who.face(x);
    walking = true;
    const ms = Math.max(200, (Math.abs(x - who.at.x) / WALK) * 1000);
    who.travel(to, [at(who.at), at(to)], ms, () => {
      walking = false;
      who.pose('stand');
      then();
    });
  };
  // A jump in an arc: over the gap to the next key, or up and down a row.
  const leap = (next: Spot, x: number, then: () => void) => {
    const to = { x, y: next.y };
    const top = { x: (who.at.x + x) / 2, y: Math.min(who.at.y, to.y) - 16 };
    who.face(x);
    who.pose('crouch');
    who.later(160, () => {
      who.pose('up');
      const frames = [at(who.at), { ...at(top), easing: 'ease-in' }, at(to)];
      who.travel(to, frames, 420 + Math.abs(to.y - who.at.y), () => {
        spot = next;
        who.pose('crouch');
        who.later(130, () => {
          who.pose('stand');
          then();
        });
      });
    });
  };
  const rest = () => {
    const what = any(['stand', 'stand', 'wave', 'sit'] as const);
    if (what === 'sit') who.sit(true);
    else who.pose(what);
    who.later(900 + Math.random() * 2600, () => {
      who.sit(false);
      next();
    });
  };
  const next = () => {
    // Nothing moves unless something is playing: it sits until then.
    if (!live()) {
      who.sit(true);
      who.later(600, () => {
        if (live()) who.sit(false);
        next();
      });
      return;
    }
    const spots = rows[row]?.spots ?? [];
    const beside = spots.filter((s) => s !== spot && Math.abs((s.x1 + s.x2) / 2 - who.at.x) < 200);
    const dice = Math.random();
    if (dice < 0.4) return walk(between(spot), rest);
    if (dice < 0.75 && beside.length > 0) {
      const s = nearest(beside, who.at.x);
      const right = s.x1 > spot.x1;
      return walk(right ? spot.x2 : spot.x1, () => leap(s, right ? s.x1 : s.x2, next));
    }
    const to = row === 0 ? 1 : row === rows.length - 1 ? row - 1 : row + any([-1, 1]);
    const there = rows[to];
    if (!there) return rest();
    const s = nearest(there.spots, who.at.x);
    const x = clamp(who.at.x, s);
    walk(clamp(x, spot), () => {
      row = to;
      leap(s, x, next);
    });
  };
  who.later(300 + start * 700, next);
  return who;
}

/**
 * The one of the crew that stayed: it sits on the top of the strip, nods while the radio plays and
 * waves when the song changes. It has no tap area, so the strip and the keys under it take every tap.
 */
export function sitter(
  layer: HTMLElement,
  strip: Element,
  song: () => string,
  still: boolean,
): Actor {
  const r = strip.getBoundingClientRect();
  const who = new Actor(layer, { x: r.left + r.width * 0.73, y: r.top + 10 }, 0.85, still);
  who.el.dataset.role = 'sitter';
  who.el.querySelector('.fig-shadow')?.remove();
  who.pose('sit');
  if (still) return who;
  // The nod is two still pictures in turn, and not an animation that runs all the time.
  const body = who.el.querySelector<HTMLElement>('.fig-body');
  let tilt = 4;
  who.every(600, () => {
    tilt = -tilt;
    if (body) body.style.transform = `rotate(${tilt}deg)`;
  });
  let heard = song();
  who.every(400, () => {
    const now = song();
    if (now === heard) return;
    heard = now;
    who.pose('wave');
    who.later(1600, () => who.pose('sit'));
  });
  return who;
}

/**
 * The asker: jumps on the key of a station this device has not played, and points down at it. A tap on
 * it only makes it point again. Its tap area is its own drawn box and no more: it is not a control,
 * and every pixel more would be a pixel of a key.
 */
export function asker(layer: HTMLElement, key: Element, still: boolean): Actor {
  const at = () => {
    const r = key.getBoundingClientRect();
    return { x: r.left + r.width * 0.7, y: r.top + 2 };
  };
  const who = new Actor(layer, at(), 0.85, still);
  who.el.dataset.role = 'asker';
  const hit = document.createElement('div');
  hit.className = 'fig-hit';
  who.el.append(hit);
  const point = () => {
    who.pose('point');
    who.hop(3);
  };
  const loop = () => {
    who.jump(20);
    who.later(1100, () => who.jump(20));
    who.later(2200, point);
    who.later(3900, loop);
  };
  hit.addEventListener('pointerdown', () => {
    who.halt();
    point();
    // Under "reduce motion" it only points: the loop changes its pose over and over.
    if (!still) who.later(1600, loop);
  });
  if (still) who.pose('point');
  else {
    who.climbIn();
    who.later(1200, loop);
  }
  return who;
}
