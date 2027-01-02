// The true roads, rivers, coast and towns of the lower 48 (land.txt), and how they are drawn on a canvas at
// any distance. Public domain: Natural Earth and the US Census Bureau. Made, and checked against its
// sources, by docs/design/drawings/437-road-trip/source/ (pack.py, then to_app.py).
//
// A line is a flat list of numbers: x, y, x, y, in kilometres. Until the roads have come, and when they do
// not, the maps' own small country (features/map/country.ts) stands in for the land.

import { COAST, INLAND_LAKES, SHORE, STATE_LINES } from '../map/country';
import { KM } from '../map/geo';
import type { Palette } from './palette';
import type { LandBy, View } from './trip';

export type Line = number[];

/** Kilometres to one step of the packed numbers. */
const GRID = 0.15;
/** Kilometres along the side of one square of the map: only those on the screen are drawn. */
const TILE = 160;

export interface Town {
  name: string;
  x: number;
  y: number;
  /** Thousands of people. */
  people: number;
}

const LAYERS = ['coast', 'borders', 'lakes', 'rivers', 'interstate', 'federal', 'state'] as const;
type Layer = (typeof LAYERS)[number];
export type Raw = Record<Layer, Line[]>;

/** The packed text by its sections: `# coast`, then its lines. */
export function sections(text: string): Map<string, string> {
  return new Map(
    text
      .split(/^# /m)
      .slice(1)
      .map((part) => {
        const end = part.indexOf('\n');
        return [part.slice(0, end), part.slice(end + 1)];
      }),
  );
}

/** Lines of `x y dx dy dx dy ...`, a minus sign standing for its own space. */
export function unpack(text: string): Line[] {
  const lines: Line[] = [];
  let line: Line = [];
  let [x, y, n, sign] = [0, 0, 0, 1];
  let any = false;
  const put = () => {
    if (!any) return;
    const first = line.length < 2;
    if (line.length % 2 === 0) {
      x = first ? n * sign : x + n * sign;
      line.push(x);
    } else {
      y = first ? n * sign : y + n * sign;
      line.push(y);
    }
    n = 0;
    sign = 1;
    any = false;
  };
  for (let i = 0; i <= text.length; i++) {
    const c = i < text.length ? text.charCodeAt(i) : 10;
    if (c >= 48 && c <= 57) {
      n = n * 10 + c - 48;
      any = true;
      continue;
    }
    put();
    if (c === 45) sign = -1;
    else if (c === 10) {
      if (line.length > 3) lines.push(line.map((v) => v * GRID));
      line = [];
    }
  }
  return lines;
}

export function townsIn(text: string): Town[] {
  return text.split('\n').flatMap((row) => {
    const [, name, x, y, people] = row.match(/^(.+) (\d+) (\d+) (\d+)$/) ?? [];
    return name ? [{ name, x: Number(x) * GRID, y: Number(y) * GRID, people: Number(people) }] : [];
  });
}

/** Fewer points, none further than `tol` km from the line (Douglas and Peucker). */
export function thin(l: Line, tol: number): Line {
  const at = (i: number) => l[i] as number;
  const last = l.length / 2 - 1;
  const keep = new Uint8Array(last + 1);
  keep[0] = 1;
  keep[last] = 1;
  const todo: [number, number][] = [[0, last]];
  for (let part = todo.pop(); part; part = todo.pop()) {
    const [i, j] = part;
    const [ax, ay] = [at(2 * i), at(2 * i + 1)];
    const [dx, dy] = [at(2 * j) - ax, at(2 * j + 1) - ay];
    const long = dx * dx + dy * dy;
    let most = tol * tol;
    let k = -1;
    for (let q = i + 1; q < j; q++) {
      const [px, py] = [at(2 * q) - ax, at(2 * q + 1) - ay];
      const t = long ? Math.max(0, Math.min(1, (px * dx + py * dy) / long)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > most) {
        most = d;
        k = q;
      }
    }
    if (k > 0) {
      keep[k] = 1;
      todo.push([i, k], [k, j]);
    }
  }
  const out: Line = [];
  for (let i = 0; i <= last; i++) if (keep[i]) out.push(at(2 * i), at(2 * i + 1));
  return out;
}

// ---- land or sea

/** Asks these shores whether there is land about: at the place itself, then in 16 directions. */
export function landIn(shores: readonly Line[]): LandBy {
  const on = (x: number, y: number) => {
    let inside = false;
    for (const l of shores) {
      let [bx, by] = [l[l.length - 2] as number, l[l.length - 1] as number];
      for (let i = 0; i < l.length; i += 2) {
        const [ax, ay] = [l[i] as number, l[i + 1] as number];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        bx = ax;
        by = ay;
      }
    }
    return inside;
  };
  return (x, y, most) => {
    if (on(x, y)) return { x, y };
    // In short steps near by, in longer ones far out.
    for (let d = 20; d <= most; d += Math.max(20, d / 8)) {
      for (let i = 0; i < 16; i++) {
        const [px, py] = [x + Math.cos((i * Math.PI) / 8) * d, y + Math.sin((i * Math.PI) / 8) * d];
        if (on(px, py)) return { x: px, y: py };
      }
    }
    return null;
  };
}

/** The maps' own shore, good to about 15 miles. */
export const roughShore = (): LandBy => landIn([SHORE.split(/[ ,]/).map((v) => Number(v) / KM)]);

// ---- on the canvas

interface Tile {
  path: Path2D;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Lines cut into squares, each one path. */
function tilesOf(lines: readonly Line[]): Tile[] {
  const tiles = new Map<string, Tile>();
  for (const l of lines) {
    let was: Tile | null = null;
    for (let i = 0; i + 3 < l.length; i += 2) {
      const [ax, ay, bx, by] = l.slice(i, i + 4) as [number, number, number, number];
      const key = `${Math.floor((ax + bx) / 2 / TILE)},${Math.floor((ay + by) / 2 / TILE)}`;
      let t = tiles.get(key);
      if (!t) {
        t = { path: new Path2D(), x0: ax, y0: ay, x1: ax, y1: ay };
        tiles.set(key, t);
      }
      if (t !== was) t.path.moveTo(ax, ay);
      t.path.lineTo(bx, by);
      t.x0 = Math.min(t.x0, ax, bx);
      t.x1 = Math.max(t.x1, ax, bx);
      t.y0 = Math.min(t.y0, ay, by);
      t.y1 = Math.max(t.y1, ay, by);
      was = t;
    }
  }
  return [...tiles.values()];
}

/** What is left of a closed shape on one side of a line (Sutherland and Hodgman). */
function cut(l: Line, axis: 0 | 1, at: number, side: 1 | -1): Line {
  const out: Line = [];
  for (let i = 0; i < l.length; i += 2) {
    const j = (i + 2) % l.length;
    const a = ((l[i + axis] as number) - at) * side;
    const b = ((l[j + axis] as number) - at) * side;
    const [ix, iy, jx, jy] = [l[i], l[i + 1], l[j], l[j + 1]] as [number, number, number, number];
    if (a >= 0) out.push(ix, iy);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push(ix + (jx - ix) * t, iy + (jy - iy) * t);
    }
  }
  return out;
}

/** Filled shapes cut into the same squares, each a hair larger so that no seam shows. */
function fillsOf(rings: readonly Line[], tile: number): Tile[] {
  const HAIR = 0.4;
  const tiles = new Map<string, Tile>();
  for (const r of rings) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < r.length; i += 2) {
      const [x, y] = [r[i] as number, r[i + 1] as number];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    for (let i = Math.floor(x0 / tile); i <= x1 / tile; i++) {
      const strip = cut(cut(r, 0, i * tile - HAIR, 1), 0, (i + 1) * tile + HAIR, -1);
      if (strip.length < 6) continue;
      for (let j = Math.floor(y0 / tile); j <= y1 / tile; j++) {
        const p = cut(cut(strip, 1, j * tile - HAIR, 1), 1, (j + 1) * tile + HAIR, -1);
        if (p.length < 6) continue;
        const key = `${i},${j}`;
        let t = tiles.get(key);
        if (!t) {
          t = {
            path: new Path2D(),
            x0: i * tile - 1,
            y0: j * tile - 1,
            x1: (i + 1) * tile + 1,
            y1: (j + 1) * tile + 1,
          };
          tiles.set(key, t);
        }
        t.path.moveTo(p[0] as number, p[1] as number);
        for (let k = 2; k < p.length; k += 2) t.path.lineTo(p[k] as number, p[k + 1] as number);
        t.path.closePath();
      }
    }
  }
  return [...tiles.values()];
}

interface Level {
  /** Drawn from this many pixels to a kilometre. */
  from: number;
  land: Tile[];
  shore: Tile[];
  lakes: Tile[];
  rivers: Tile[];
  borders: Tile[];
  interstate: Tile[];
  federal: Tile[];
  state: Tile[];
}

/** The whole country, the way down, and close up: each has only what can be seen from there. */
const DISTANCES: readonly { from: number; tol: number; layers: readonly Layer[] }[] = [
  { from: 0, tol: 4, layers: ['coast', 'borders', 'lakes', 'interstate'] },
  {
    from: 0.35,
    tol: 1.2,
    layers: ['coast', 'borders', 'lakes', 'rivers', 'interstate', 'federal'],
  },
  { from: 1.1, tol: 0, layers: LAYERS },
];

export interface Land {
  /** The nearest distance first. */
  levels: Level[];
  towns: Town[];
  by: LandBy;
}

/**
 * Makes the land from its text, a bit at a time: `breathe` is waited for between the bits, so that a
 * finger is answered meanwhile.
 */
export async function makeLand(text: string, breathe: () => Promise<void>): Promise<Land> {
  const parts = sections(text);
  const raw = {} as Raw;
  for (const layer of LAYERS) {
    raw[layer] = unpack(parts.get(layer) ?? '');
    await breathe();
  }
  const levels: Level[] = [];
  for (const { from, tol, layers } of DISTANCES) {
    const lines = {} as Raw;
    for (const layer of LAYERS) {
      const all = layers.includes(layer) ? raw[layer] : [];
      lines[layer] = tol ? all.map((l) => thin(l, tol)) : all;
      if (tol) await breathe();
    }
    const tile = from ? TILE : 9999;
    const made = {} as Level;
    made.from = from;
    for (const [name, make] of [
      ['land', () => fillsOf(lines.coast, tile)],
      ['lakes', () => fillsOf(lines.lakes, tile)],
      ['shore', () => tilesOf(lines.coast)],
      ['rivers', () => tilesOf(lines.rivers)],
      ['borders', () => tilesOf(lines.borders)],
      ['interstate', () => tilesOf(lines.interstate)],
      ['federal', () => tilesOf(lines.federal)],
      ['state', () => tilesOf(lines.state)],
    ] as const) {
      made[name] = make();
      await breathe();
    }
    levels.unshift(made);
  }
  // The mainland and the larger islands, in few points: it is asked on every frame.
  const shores = raw.coast
    .map((l) => thin(l, 3))
    .filter((l) => l.length > 12)
    .sort((a, b) => b.length - a.length)
    .slice(0, 40);
  return { levels, towns: townsIn(parts.get('towns') ?? ''), by: landIn(shores) };
}

let rough: { land: Path2D; lines: Path2D; lakes: Path2D } | null = null;

export interface Draw {
  ctx: CanvasRenderingContext2D;
  /** Only stations have colour: all of the land is ink, cream and what lies between. */
  colours: Palette;
  view: View;
  wide: number;
  high: number;
  /** How many real pixels one of the page's takes. */
  dpr: number;
  /** Draws on the land and under the roads: the stations' pools. */
  under: (z: number) => void;
}

/** The country before its roads have come. */
function drawRough({ ctx, colours, view, wide, high, dpr, under }: Draw): void {
  rough ??= {
    land: new Path2D(COAST),
    lines: new Path2D(STATE_LINES),
    lakes: new Path2D(INLAND_LAKES),
  };
  const { x, y, z } = view;
  const inKm = () =>
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (wide / 2 - x * z) * dpr, (high / 2 - y * z) * dpr);
  inKm();
  ctx.scale(1 / KM, 1 / KM);
  ctx.fillStyle = colours.ground;
  ctx.fill(rough.land);
  ctx.fillStyle = colours.water;
  ctx.fill(rough.lakes);
  inKm();
  under(z);
  ctx.scale(1 / KM, 1 / KM);
  ctx.strokeStyle = colours.ink;
  ctx.lineWidth = (KM / z) * 0.8;
  ctx.globalAlpha = 0.3;
  ctx.stroke(rough.lines);
  ctx.lineWidth = (KM / z) * 1.2;
  ctx.globalAlpha = 0.75;
  ctx.stroke(rough.land);
  ctx.globalAlpha = 1;
}

/** One picture of the land. `land` is null until the roads have come. */
export function drawLand(land: Land | null, draw: Draw): void {
  const { ctx, colours, view, wide, high, dpr, under } = draw;
  const { x, y, z } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = colours.water;
  ctx.fillRect(0, 0, wide, high);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const level = land?.levels.find((l) => z >= l.from);
  if (!land || !level) {
    drawRough(draw);
    return;
  }
  const see = {
    x0: x - (wide / 2 + 3) / z,
    x1: x + (wide / 2 + 3) / z,
    y0: y - (high / 2 + 3) / z,
    y1: y + (high / 2 + 3) / z,
  };
  const seen = (t: Tile) => t.x1 >= see.x0 && t.x0 <= see.x1 && t.y1 >= see.y0 && t.y0 <= see.y1;
  const fill = (tiles: Tile[], colour: string) => {
    ctx.fillStyle = colour;
    for (const t of tiles) if (seen(t)) ctx.fill(t.path);
  };
  const line = (tiles: Tile[], colour: string, px: number, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = px / z;
    for (const t of tiles) if (seen(t)) ctx.stroke(t.path);
    ctx.globalAlpha = 1;
  };
  ctx.setTransform(z * dpr, 0, 0, z * dpr, (wide / 2 - x * z) * dpr, (high / 2 - y * z) * dpr);
  // Lines grow as you come down to them, from a thread to a road.
  const near = Math.max(0, Math.min(1, (z - 0.1) / 1.9));
  fill(level.land, colours.ground);
  line(level.rivers, colours.water, 1 + near);
  fill(level.lakes, colours.water);
  under(z);
  line(level.borders, colours.ink, 0.7 + near * 0.7, 0.3);
  line(level.shore, colours.ink, 1 + near * 0.6, 0.75);
  line(level.state, colours.ink, 0.8, 0.3);
  line(level.federal, colours.ink, 0.5 + near * 0.8, 0.25 + near * 0.3);
  line(level.interstate, colours.ink, 0.7 + near * 3.1, 0.35 + near * 0.65);
  if (near > 0.35) line(level.interstate, colours.cream, near * 1.3);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (z > 0.7) drawTowns(land.towns, draw);
}

function drawTowns(towns: readonly Town[], { ctx, colours, view, wide, high }: Draw): void {
  ctx.font = '400 17px VT323, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const taken: { px: number; py: number; end: number }[] = [];
  for (const t of towns) {
    const px = (t.x - view.x) * view.z + wide / 2;
    const py = (t.y - view.y) * view.z + high / 2;
    if (px < -90 || px > wide + 9 || py < -9 || py > high + 9) continue;
    if (t.people < 500 && view.z < 1.15) continue;
    ctx.fillStyle = colours.ink;
    ctx.strokeStyle = colours.ground;
    ctx.lineWidth = 3;
    ctx.fillRect(px - 3, py - 3, 6, 6);
    // The larger town comes first, and keeps its name where two would run together.
    const end = px + 9 + t.name.length * 7;
    if (taken.some((o) => px < o.end && end > o.px && Math.abs(py - o.py) < 13)) continue;
    taken.push({ px, py, end });
    ctx.strokeText(t.name, px + 7, py - 1);
    ctx.fillText(t.name, px + 7, py - 1);
  }
}
