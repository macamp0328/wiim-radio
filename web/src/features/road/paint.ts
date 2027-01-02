// One picture of the road trip: the land, the stations' pools and faces, and the bike.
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

/** Faces clear of each other and of the bike, each on a stalk from its city. `between` goes under them. */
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

/** Where a knee or an elbow bends, between two ends, with both halves this long. */
function joint(a: Spot, b: Spot, half: number, side: 1 | -1): Spot {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const out = Math.sqrt(Math.max(0, half * half - (d * d) / 4)) * side;
  return { x: a.x + dx / 2 + (dy / d) * out, y: a.y + dy / 2 - (dx / d) * out };
}

const WHEELS = [-12.5, 12.5] as const;
/** The height of the axles and of the pedals. */
const AXLE = 9;

/**
 * A rider on a bike, from the side: from above a bike is no more than a line. It looks left or right, tips
 * its nose up or down the way it goes, and its light shines exactly that way.
 */
function drawBike(
  { ctx, colours, trip }: Scene,
  at: Spot,
  { size, lift }: { size: number; lift: number },
): void {
  const { turn, speed, face, pedal } = trip.bike;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  // The light first, under the bike. It reaches further the faster it goes.
  ctx.save();
  ctx.rotate(turn);
  const beam = 30 + speed * 46;
  const glow = ctx.createLinearGradient(12, 0, 12 + beam, 0);
  glow.addColorStop(0, `${colours.cream}f2`);
  glow.addColorStop(1, `${colours.cream}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(10, -4);
  ctx.lineTo(12 + beam, -4 - beam * 0.36);
  ctx.lineTo(12 + beam, 4 + beam * 0.36);
  ctx.lineTo(10, 4);
  ctx.fill();
  ctx.restore();

  ctx.scale(face, 1);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.28;
  ctx.fillStyle = colours.ink;
  ctx.beginPath();
  ctx.ellipse(1, AXLE + 9.5 + lift, 20, 3.5, 0, 0, FULL);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.rotate(Math.sin(turn) * 0.38);

  const foot = (by: number) => ({
    x: -1 + Math.cos(pedal + by) * 4.2,
    y: AXLE + Math.sin(pedal + by) * 4.2,
  });
  const [hip, neck, hand] = [
    { x: -6.5, y: -7.5 },
    { x: 2, y: -17.5 },
    { x: 9.5, y: -7 },
  ];
  const wheels = new Path2D();
  for (const x of WHEELS) {
    wheels.moveTo(x + 8, AXLE);
    wheels.arc(x, AXLE, 8, 0, FULL);
  }
  const spokes = new Path2D();
  for (const x of WHEELS) {
    for (const by of [0, Math.PI / 2]) {
      const [c, s] = [Math.cos(pedal * 1.6 + by) * 6.5, Math.sin(pedal * 1.6 + by) * 6.5];
      spokes.moveTo(x - c, AXLE - s);
      spokes.lineTo(x + c, AXLE + s);
    }
  }
  const frame = new Path2D(
    'M-12.5 9L-6 -2L7 -2L-1 9ZM-6 -2L-1 9M12.5 9L6.5 -4.5L10 -6.5M-9.5 -4.5L-3.5 -4.5',
  );
  const body = new Path2D();
  const limb = (a: Spot, b: Spot, half: number, side: 1 | -1) => {
    const bend = joint(a, b, half, side);
    body.moveTo(a.x, a.y);
    body.lineTo(bend.x, bend.y);
    body.lineTo(b.x, b.y);
  };
  limb(hip, foot(0), 9.6, 1);
  limb(hip, foot(Math.PI), 9.6, 1);
  body.moveTo(hip.x, hip.y);
  body.lineTo(neck.x, neck.y);
  limb({ x: 1, y: -16 }, hand, 6.6, -1);
  const head = new Path2D();
  head.arc(5, -23.5, 5.6, 0, FULL);
  const helmet = new Path2D('M-1.4 -24.5A6.4 6.4 0 0 1 11.4 -25.5Z');

  // Cream round all of it, so that no road or name under it runs into its lines.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colours.cream;
  ctx.fillStyle = colours.cream;
  ctx.fill(wheels);
  for (const [path, wide] of [
    [wheels, 6.5],
    [frame, 6],
    [body, 7],
    [head, 6],
    [helmet, 5],
  ] as const) {
    ctx.lineWidth = wide;
    ctx.stroke(path);
  }
  ctx.strokeStyle = colours.ink;
  ctx.lineWidth = 0.9;
  ctx.stroke(spokes);
  ctx.lineWidth = 2.5;
  ctx.stroke(wheels);
  ctx.lineWidth = 2;
  ctx.stroke(frame);
  ctx.lineWidth = 3;
  ctx.stroke(body);
  ctx.fill(head);
  ctx.lineWidth = 2;
  ctx.stroke(head);
  ctx.fillStyle = colours.ink;
  ctx.fill(helmet);
  ctx.stroke(helmet);
  ctx.restore();
}

/** Whoever is near enough: up from the ground, larger the nearer you are, and singing once you hear them. */
function risen(trip: Trip): Head[] {
  const v = trip.view();
  return trip.places.flatMap((place): Head[] => {
    const d = far(place, trip.bike);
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
  const { bike, mid, room, nearZ } = trip;
  const box = { x0: 0, x1: room.wide, y0: 16, y1: room.high - 16 };
  const shown: Shown[] = [];
  const turns: number[] = [];
  const said: { x: number; y: number; half: number }[] = [];
  for (const place of [...trip.places].sort((a, b) => far(a, bike) - far(b, bike))) {
    const d = far(place, bike);
    if (d > 1300 || shown.length === 3) break;
    if (d < place.reach * FEEL.wake) continue;
    const [ux, uy] = [(place.x - bike.x) / d, (place.y - bike.y) / d];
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

/** Draws it all. What it gives back are the faces a finger can tap, where they stand on the glass. */
export function paint(scene: Scene): Shown[] {
  const { ctx, colours, trip, land, dpr, now } = scene;
  const { wide, high } = trip.room;
  const { bike, depth, hop } = trip;
  const view = trip.view();
  const under = (z: number) => pools(ctx, trip.places, z);
  drawLand(land, { ctx, colours, view, wide, high, dpr, under });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const at = trip.onScreen(bike, view);
  let lift = 0;
  if (hop) {
    const t = ease(clamp((now - hop.at) / FEEL.hop, 0, 1));
    const was = trip.onScreen(hop, view);
    lift = Math.sin(t * Math.PI) * 22;
    at.x = was.x + (at.x - was.x) * t;
    at.y = was.y + (at.y - was.y) * t - lift;
  }
  const near = depth === 1 ? 1 : clamp((depth - 0.55) / 0.45, 0, 1);
  // Over the stalks and under the faces: nothing pokes through the bike, and its lights never wash over a name.
  const mine = () => {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = 1;
    drawBike(scene, at, { size: 0.85 + 0.2 * near, lift });
    ctx.globalAlpha = alpha;
  };
  const body = [{ x: at.x, y: at.y - 3, size: 48 }];
  const small = near < 1 ? atHome(trip) : [];
  if (near < 1) {
    ctx.globalAlpha = 1 - near;
    drawHeads(scene, small, body, near ? undefined : mine);
    ctx.globalAlpha = 1;
  }
  if (near === 0) return small;
  ctx.globalAlpha = near;
  const heads = risen(trip);
  drawHeads(scene, heads, body, mine);
  ctx.globalAlpha = 1;
  if (near < 1) return near < 0.5 ? small : heads;
  return [...heads, ...lookingIn(scene)];
}
