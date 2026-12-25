// Prototype: faces stand AT their cities, and only step aside from each other.
import { inOutline, MAP_WIDTH, OUTLINE, type Point, project } from '../features/map/geo';
export interface Body { id: string; city: Point; at: Point; size?: number; big?: number }
/** The empty West gives some of its room to the crowded East, and the whole stands a little taller. */
export const lean = (tall: number) => (p: Point): Point => {
  const west = 0.8, east = 1.14, knee = 60, m = 165;
  // slope goes smoothly from west to east round m
  const x = p.x; const t = (x - m) / knee;
  const soft = knee * Math.log1p(Math.exp(t));
  return { x: 4 + west * x + (east - west) * soft * 0.98, y: 80 + (p.y - 80) * tall };
};
export interface Opts { across: number; down: number; edge: { l: number; t: number; r: number; b: number } }
export function settle(sites: { id: string; lat: number; lon: number; fixed?: Point; size?: number }[], o: Opts, warp: (p: Point) => Point = (p) => p, big?: { id: string; by: number }): Body[][] {
  const bodies: Body[] = sites
    .map((s) => { let real = project(s.lat, s.lon);
      for (let k = 0; k < 40 && !s.fixed && ![[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]].every(([x, y]) => inOutline({ x: real.x + x!, y: real.y + y! })); k++)
        real = { x: real.x + (172 - real.x) * 0.012, y: real.y + (75 - real.y) * 0.012 };
      const city = s.fixed ?? warp(real); return { id: s.id, size: s.size, city, at: { ...city } }; })
    .sort((a, b) => a.city.x - b.city.x || a.city.y - b.city.y || a.id.localeCompare(b.id));
  // same city: a hair apart, so they know which way to go
  bodies.forEach((b, i) => { const t = i * 2.4; b.at.x += Math.cos(t) * 0.6; b.at.y += Math.sin(t) * 0.6; });
  const film: Body[][] = [];
  const steps = big ? 560 : 420;
  for (let n = 0; n < steps; n++) {
    const grow = Math.min(1, (n + 1) / 220); // they swell to full size, slowly
    const pull = n < 300 ? 0.03 : 0;
    for (const b of bodies) { b.at.x += (b.city.x - b.at.x) * pull; b.at.y += (b.city.y - b.at.y) * pull; }
    if (big && n >= 420) for (const b of bodies) if (b.id === big.id) b.big = 1 + (big.by - 1) * Math.min(1, (n - 419) / 80);
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i]!, b = bodies[j]!;
          const m = a.size && b.size ? 0 : (a.size ?? b.size ?? 1) * (((a.big ?? 1) + (b.big ?? 1)) / 2); if (!m) continue;
          const dx = (b.at.x - a.at.x) / (o.across * grow * m), dy = (b.at.y - a.at.y) / (o.down * grow * m);
          const d = Math.hypot(dx, dy) || 0.001;
          if (d >= 1) continue;
          const push = (1 - d) / 2 / d;
          const px = dx * push * o.across * grow * m, py = dy * push * o.down * grow * m;
          const ka = a.size ? 0 : b.size ? 2 : 1, kb = b.size ? 0 : a.size ? 2 : 1;
          a.at.x -= px * ka; a.at.y -= py * ka; b.at.x += px * kb; b.at.y += py * kb;
        }
    for (const b of bodies) {
      const g = ((b.big ?? 1) - 1) * o.across * 0.42;
      b.at.x = Math.max(o.edge.l + g, Math.min(MAP_WIDTH - o.edge.r - g, b.at.x));
      b.at.y = Math.max(o.edge.t + g, Math.min(o.edge.b - g, b.at.y));
    }
    if (n % 2 === 0 || n === steps - 1) film.push(bodies.map((b) => ({ ...b, at: { ...b.at } })));
  }
  return film;
}
/** The coast as a rubber band: the faces press it out as they settle. */
export function stretch(film: Body[][], room: number, skip: string[] = [], warp: (p: Point) => Point = (p) => p): Point[] {
  const rest: Point[] = [];
  OUTLINE.forEach((p, i) => {
    const q = OUTLINE[(i + 1) % OUTLINE.length]!;
    const n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 3));
    for (let k = 0; k < n; k++) rest.push({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n });
  });
  rest.forEach((p, i) => { rest[i] = warp(p); });
  let off = rest.map(() => ({ x: 0, y: 0 }));
  const N = rest.length;
  const press = (frame: Body[], full: number) => {
    for (const b of frame) {
      if (skip.includes(b.id)) continue;
      const r = full * (b.big ?? 1);
      for (let i = 0; i < N; i++) {
        const x = rest[i]!.x + off[i]!.x - b.at.x, y = rest[i]!.y + off[i]!.y - b.at.y;
        const d = Math.hypot(x, y) || 0.01;
        if (d < r) { off[i]!.x += (x / d) * (r - d); off[i]!.y += (y / d) * (r - d); }
      }
    }
  };
  film.forEach((frame, f) => {
    const r = room * Math.min(1, (f + 3) / 110);
    for (let s = 0; s < 3; s++) {
      off = off.map((o, i) => {
        const a = off[(i + N - 1) % N]!, b = off[(i + 1) % N]!;
        return { x: (o.x * 0.4 + (a.x + b.x) * 0.3) * 0.995, y: (o.y * 0.4 + (a.y + b.y) * 0.3) * 0.995 };
      });
      press(frame, r);
    }
  });
  return rest.map((p, i) => ({ x: p.x + off[i]!.x, y: p.y + off[i]!.y }));
}
export const smooth = (pts: readonly Point[]) => {
  const n = pts.length; const f = (v: number) => v.toFixed(1);
  const mid = (a: Point, b: Point) => `${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}`;
  return `M${mid(pts[n - 1]!, pts[0]!)}${pts.map((p, i) => `Q${f(p.x)} ${f(p.y)} ${mid(p, pts[(i + 1) % n]!)}`).join('')}Z`;
};
