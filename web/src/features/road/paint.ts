// One picture of the road trip: the land, the stations' pools and faces, and the car.
import { stationColours } from '../../theme/station';
import { FEEL, MILE } from './feel';
import { drawLand, type Land } from './land';
import { far } from './near';
import type { Palette } from './palette';
import { PICTURE, type Pictures } from './pictures';
import type { Place, Spot } from './places';
import { ease, type Trip } from './trip';

export interface Scene {
  ctx: CanvasRenderingContext2D;
  colours: Palette;
  trip: Trip;
  land: Land | null;
  dpr: number;
  now: number;
  /** The slot of the station that plays. */
  playing: number | null;
  faceOf: (place: Place) => Pictures | undefined;
}

/** A face as it was drawn, to know it under a finger. */
export interface Shown extends Spot {
  place: Place;
  size: number;
}

interface Head extends Shown {
  /** Where its city is. */
  dot: Spot;
  sing: boolean;
  /** Its name shows from here up (0 to 1). */
  up: number;
}
/** Something the faces keep clear of. */
interface Block extends Spot {
  size: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const FULL = Math.PI * 2;

/** The middle of a key's own plastic: pale, and full of its hue. */
function plastic(place: Place): string {
  const { face, lip } = stationColours(place.look);
  return face.match(/oklch\([^)]*\)/g)?.[1] ?? lip;
}

function pools(ctx: CanvasRenderingContext2D, places: readonly Place[], z: number): void {
  for (const s of places) {
    // From far off a small station's reach is a pixel or two: never less than a dot.
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(s.reach, 3 / z), 0, FULL);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = plastic(s);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2 / z;
    ctx.strokeStyle = stationColours(s.look).side;
    if (s.reach * z > 5) ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Moves faces apart, and off whatever stands still, inside the width of the screen. */
export function spread(heads: Shown[], blocks: readonly Block[], wide: number, named = true): void {
  for (let turn = 0; turn < 14; turn++) {
    heads.forEach((a, i) => {
      const push = (b: Block, both: boolean) => {
        const dx = a.x - b.x || (i % 2 ? 0.5 : -0.5);
        const dy = a.y - b.y || 0.1;
        const d = Math.hypot(dx, dy);
        // One under another: the upper one's name needs room too.
        const room = (a.size + b.size) / 2 + (named && Math.abs(dy) > Math.abs(dx) ? 17 : 3);
        if (d >= room) return;
        const by = (room - d) / d / (both ? 2 : 1);
        a.x += dx * by;
        a.y += dy * by;
        if (both) {
          b.x -= dx * by;
          b.y -= dy * by;
        }
      };
      for (const b of heads.slice(i + 1)) push(b, true);
      for (const b of blocks) push(b, false);
      a.x = clamp(a.x, a.size / 2 + 2, wide - a.size / 2 - 2);
      if (!named) a.y = Math.max(a.y, a.size / 2 + 2);
    });
  }
}

function label({ ctx, colours }: Scene, words: string, x: number, y: number): void {
  const size = 13;
  ctx.font = `400 ${size}px "Bagel Fat One", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(words).width + 10;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.7, w, size * 1.4, 6);
  ctx.fillStyle = colours.cream;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colours.ink;
  ctx.stroke();
  ctx.fillStyle = colours.ink;
  ctx.fillText(words, x, y + 0.5);
}

function drawFace({ ctx, colours, playing, faceOf }: Scene, s: Shown, sing: boolean): void {
  const { place, x, y, size } = s;
  if (place.slot === playing) {
    // On air: a pale disc ringed in the station's neon, as on the signal map.
    ctx.beginPath();
    ctx.arc(x, y, size / 2 + 3, 0, FULL);
    ctx.fillStyle = colours.cream;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = stationColours(place.look).neon;
    ctx.stroke();
  }
  const pics = faceOf(place);
  const pic = (sing ? pics?.sing : pics?.rest) ?? pics?.rest;
  const big = size * PICTURE;
  if (pic) {
    ctx.drawImage(pic, x - big / 2, y - big / 2, big, big);
    return;
  }
  // Until its picture is ready, and if that never comes.
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, FULL);
  ctx.fillStyle = plastic(place);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = colours.ink;
  ctx.stroke();
}

/** Faces clear of each other and of the car, each on a stalk from its city. `between` goes under them. */
function drawHeads(scene: Scene, heads: Head[], blocks: Block[], between?: () => void): void {
  const { ctx, colours, trip } = scene;
  spread(
    heads,
    blocks,
    trip.room.wide,
    heads.some((h) => h.up > 0),
  );
  ctx.lineCap = 'round';
  for (const h of heads) {
    ctx.strokeStyle = colours.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(h.dot.x, h.dot.y);
    ctx.lineTo(h.x, h.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(h.dot.x, h.dot.y, 3, 0, FULL);
    ctx.fillStyle = colours.ink;
    ctx.fill();
  }
  between?.();
  for (const h of heads) drawFace(scene, h, h.sing);
  for (const h of heads) {
    if (h.up > 0.35) label(scene, h.place.short, h.x, h.y + h.size / 2 + 3);
  }
}

function drawCar(
  { ctx, colours }: Scene,
  at: Spot,
  turn: number,
  { size, lift, speed }: { size: number; lift: number; speed: number },
): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  ctx.save();
  ctx.translate(2 + lift * 0.2, 3 + lift);
  ctx.rotate(turn);
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = colours.ink;
  ctx.beginPath();
  ctx.roundRect(-19, -11, 38, 22, 8);
  ctx.fill();
  ctx.restore();
  ctx.rotate(turn);
  // Its lights reach further the faster it goes.
  const beam = 26 + speed * 46;
  const glow = ctx.createLinearGradient(18, 0, 18 + beam, 0);
  glow.addColorStop(0, `${colours.cream}f2`);
  glow.addColorStop(1, `${colours.cream}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(17, -8);
  ctx.lineTo(18 + beam, -8 - beam * 0.32);
  ctx.lineTo(18 + beam, 8 + beam * 0.32);
  ctx.lineTo(17, 8);
  ctx.fill();
  ctx.fillStyle = colours.ink;
  for (const [x, y] of [
    [-12, -13],
    [6, -13],
    [-12, 8],
    [6, 8],
  ] as const) {
    ctx.fillRect(x, y, 8, 5);
  }
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = colours.ink;
  ctx.fillStyle = colours.cream;
  ctx.beginPath();
  ctx.roundRect(-19, -10.5, 38, 21, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colours.ink;
  ctx.beginPath();
  ctx.roundRect(3, -7.5, 6, 15, 2.5);
  ctx.roundRect(-13, -7, 4, 14, 2);
  ctx.fill();
  ctx.restore();
}

/** Whoever is near enough: up from the ground, larger the nearer you are, and singing once you hear them. */
function risen(trip: Trip): Head[] {
  const v = trip.view();
  return trip.places.flatMap((place): Head[] => {
    const d = far(place, trip.car);
    const t = 1 - d / (place.reach * FEEL.wake);
    if (t <= 0) return [];
    const up = ease(clamp(t * 4, 0, 1));
    const size = (30 + 56 * t) * up;
    const dot = trip.onScreen(place, v);
    const y = dot.y - (size * 0.5 + 12) * up;
    return [{ place, dot, x: dot.x, y, size, sing: d <= place.reach, up }];
  });
}

/** From far off: everyone at home, small, over the dot of their city. */
function atHome(trip: Trip): Head[] {
  const v = trip.view();
  const { wide, high } = trip.room;
  const size = clamp(26 * Math.sqrt((v.z * 4740) / 427), 26, 44);
  return trip.places.flatMap((place): Head[] => {
    const dot = trip.onScreen(place, v);
    if (dot.x < -20 || dot.x > wide + 20 || dot.y < -20 || dot.y > high + 40) return [];
    const main = place === trip.here[0];
    return [
      {
        place,
        dot,
        x: dot.x,
        y: dot.y - size * 0.65,
        size: main ? size * 1.23 : size,
        sing: main,
        up: 0,
      },
    ];
  });
}

/** Up to three more look in from the edge of the screen, so that an empty place always leads somewhere. */
function lookingIn(scene: Scene): Shown[] {
  const { ctx, trip } = scene;
  const { car, mid, room, nearZ } = trip;
  const box = { x0: 0, x1: room.wide, y0: 16, y1: room.high - 16 };
  const shown: Shown[] = [];
  const turns: number[] = [];
  const said: { x: number; y: number; half: number }[] = [];
  for (const place of [...trip.places].sort((a, b) => far(a, car) - far(b, car))) {
    const d = far(place, car);
    if (d > 1300 || shown.length === 3) break;
    if (d < place.reach * FEEL.wake) continue;
    const [ux, uy] = [(place.x - car.x) / d, (place.y - car.y) / d];
    const [px, py] = [mid.x + ux * d * nearZ, mid.y + uy * d * nearZ];
    if (px > box.x0 && px < box.x1 && py > box.y0 && py < box.y1) continue;
    const turn = Math.atan2(uy, ux);
    if (turns.some((o) => Math.abs(Math.atan2(Math.sin(o - turn), Math.cos(o - turn))) < 0.42)) {
      continue;
    }
    turns.push(turn);
    const reach = Math.min(
      ux ? ((ux > 0 ? box.x1 : box.x0) - mid.x) / ux : Number.POSITIVE_INFINITY,
      uy ? ((uy > 0 ? box.y1 : box.y0) - mid.y) / uy : Number.POSITIVE_INFINITY,
    );
    const at = {
      place,
      x: mid.x + ux * reach,
      y: mid.y + uy * reach,
      size: clamp(62 - d / 22, 34, 58),
    };
    drawFace(scene, at, false);
    const words = `${place.short} ${Math.round(d / MILE)} mi`;
    ctx.font = '400 13px "Bagel Fat One", sans-serif';
    const half = ctx.measureText(words).width / 2 + 8;
    // The words stand inside the edge, clear of the face and of the words before them.
    const x = clamp(at.x - ux * (at.size / 2 + half), half + 3, room.wide - half - 3);
    let y = clamp(at.y - uy * (at.size / 2 + 13), 14, room.high - 14);
    const over = said.find((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 21);
    if (over) y = over.y + (y < over.y || over.y > room.high - 40 ? -21 : 21);
    said.push({ x, y, half });
    label(scene, words, x, y);
    shown.push(at);
  }
  return shown;
}

/** Draws it all. What it gives back are the faces a finger can tap close up. */
export function paint(scene: Scene): Shown[] {
  const { ctx, colours, trip, land, dpr, now } = scene;
  const { wide, high } = trip.room;
  const { car, depth, hop } = trip;
  const view = trip.view();
  const under = (z: number) => pools(ctx, trip.places, z);
  drawLand(land, { ctx, colours, view, wide, high, dpr, under });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const at = trip.onScreen(car, view);
  let lift = 0;
  if (hop) {
    const t = ease(clamp((now - hop.at) / FEEL.hop, 0, 1));
    const was = trip.onScreen(hop, view);
    lift = Math.sin(t * Math.PI) * 22;
    at.x = was.x + (at.x - was.x) * t;
    at.y = was.y + (at.y - was.y) * t - lift;
  }
  const near = depth === 1 ? 1 : clamp((depth - 0.55) / 0.45, 0, 1);
  // Over the stalks and under the faces: nothing pokes through the car, and its lights never wash over a name.
  const mine = () => {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = 1;
    drawCar(scene, at, car.turn, { size: 0.8 + 0.2 * near, lift, speed: car.speed });
    ctx.globalAlpha = alpha;
  };
  const body = [{ x: at.x, y: at.y, size: 40 }];
  if (near < 1) {
    ctx.globalAlpha = 1 - near;
    drawHeads(scene, atHome(trip), body, near ? undefined : mine);
    ctx.globalAlpha = 1;
  }
  if (near === 0) return [];
  ctx.globalAlpha = near;
  const heads = risen(trip);
  drawHeads(scene, heads, body, mine);
  ctx.globalAlpha = 1;
  return near === 1 ? [...heads, ...lookingIn(scene)] : heads;
}
