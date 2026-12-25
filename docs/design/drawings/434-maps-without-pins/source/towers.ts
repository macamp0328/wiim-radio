// Where each tower stands and how its mast leans, so that no two tangle. Pure, so that check.ts can count the tangles.
export type P = { x: number; y: number };
export type Kind = 'lattice' | 'guyed' | 'skyscraper' | 'hill' | 'roof';
export type Station = { id: number; name: string; town: P; kind: Kind };
export type Mast = { f: P; top: P; kind: Kind; name: string; faces: { id: number; off: P }[] };
/** In option B stations of one area share a mast. Only WXYC and WUNC really do (option A). */
const SHARE: Record<'A' | 'B', string[][]> = { A: [['WXYC', 'WUNC']], B: [['WXYC', 'WUNC', 'WNCU'], ['WKCR', 'WFMU']] };
const OFF: P[][] = [[], [{ x: 0, y: 0 }], [{ x: -0.57, y: 0 }, { x: 0.57, y: 0 }], [{ x: -0.57, y: 0 }, { x: 0.57, y: 0 }, { x: 0, y: -1.02 }]];
const TALL: Record<Kind, number> = { guyed: 1.3, lattice: 1.12, skyscraper: 1.45, hill: 1.12, roof: 1.02 };
const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const cross = (a: Mast, b: Mast) => side(a.f, a.top, b.f) * side(a.f, a.top, b.top) < 0 && side(b.f, b.top, a.f) * side(b.f, b.top, a.top) < 0;
/** How far a point is from a mast. */
export const reach = (p: P, m: Mast) => { const dx = m.top.x - m.f.x, dy = m.top.y - m.f.y, t = Math.max(0, Math.min(1, ((p.x - m.f.x) * dx + (p.y - m.f.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - m.f.x - t * dx, p.y - m.f.y - t * dy); };
export const spots = (m: Mast, face: number) => m.faces.map((o) => ({ x: m.top.x + o.off.x * face, y: m.top.y + o.off.y * face }));

export function stand(list: Station[], you: P, face: number, width: number, way: 'A' | 'B'): Mast[] {
  const taken = new Set<string>(), masts: Mast[] = [];
  const add = (ss: Station[]) => { const s = ss[0]!; masts.push({ f: { ...s.town }, top: { x: s.town.x, y: s.town.y - TALL[s.kind] * face }, kind: s.kind, name: s.name, faces: ss.map((o, i) => ({ id: o.id, off: OFF[ss.length]![i]! })) }); };
  for (const g of SHARE[way]) { const ss = g.map((n) => list.find((s) => s.name.startsWith(n))!); ss.forEach((s) => taken.add(s.name)); add(ss); }
  for (const s of list) if (!taken.has(s.name)) add([s]);
  // Feet stand a little apart, and never on the listener
  const gap = face * 0.62;
  for (let r = 0; r < 80; r++) for (let i = 0; i < masts.length; i++) {
    const A = masts[i]!.f; const yd = Math.hypot(A.x - you.x, (A.y - you.y) * 1.3) || 0.1; if (yd < gap * 0.85) { const e = gap * 0.85 - yd, z = A.x >= you.x ? 1 : -1; A.x += (Math.abs(A.x - you.x) < 1 ? z : (A.x - you.x) / yd) * e; A.y += ((A.y - you.y) / yd) * e * 0.8; }
    for (let j = i + 1; j < masts.length; j++) { const B = masts[j]!.f, dx = B.x - A.x || 0.1, dy = B.y - A.y, d = Math.hypot(dx, dy * 1.3) || 0.1; if (d < gap) { const e = (gap - d) / 2; A.x -= (dx / d) * e; B.x += (dx / d) * e; A.y -= (dy / d) * e * 0.8; B.y += (dy / d) * e * 0.8; } }
  }
  const pair = (a: Mast, b: Mast) => {
    let c = cross(a, b) ? 60 : 0; const A = spots(a, face), B = spots(b, face);
    for (const p of A) for (const q of B) { const d = Math.hypot((p.x - q.x) / 1.12, (p.y - q.y) / 1.14) / face; if (d < 1) c += 25 + 90 * (1 - d); }
    for (const [ps, m] of [[A, b], [B, a]] as const) for (const p of ps) { const d = reach(p, m) / face; if (d < 0.62) c += 12 + 40 * (0.62 - d); if (Math.hypot(p.x - m.f.x, p.y - m.f.y + face * 0.2) < face * 0.72) c += 12; }
    return c;
  };
  const own = (m: Mast) => {
    const lean = (m.top.x - m.f.x) / face, tall = (m.f.y - m.top.y) / face - TALL[m.kind]; const slope = Math.abs(m.top.x - m.f.x) / Math.max(1, m.f.y - m.top.y);
    // a mast may lean, not topple
    let c = 4 * lean * lean + (slope > 0.3 ? 90 * (slope - 0.3) : 0) + (slope > 0.6 ? 60 : 0) + (tall > 0 ? 2.5 * tall * tall + 3 * tall : 25 * tall * tall);
    for (const p of spots(m, face)) { if (p.x < face * 0.62 || p.x > width - face * 0.62 || p.y < face * 0.8) c += 500; const d = Math.hypot(p.x - you.x, p.y - you.y) / face; if (d < 0.95) c += 40 + 60 * (0.95 - d); if (p.y > m.f.y - face * 0.85) c += 200; }
    const d = reach(you, m) / face; if (d < 0.25) c += 25;
    return c;
  };
  let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  let best = masts.map((m) => ({ ...m.top })), least = Infinity;
  for (let run = 0; run < 5; run++) {
    masts.forEach((m) => { m.top = { x: m.f.x + (rnd() - 0.5) * face, y: Math.max(face * 1.9, m.f.y - TALL[m.kind] * face - rnd() * face * 0.6) }; });
    const N = 30000; const cost = (i: number) => { let c = own(masts[i]!); for (let j = 0; j < masts.length; j++) if (j !== i) c += pair(masts[i]!, masts[j]!); return c; };
    for (let n = 0; n < N; n++) { const heat = 14 * (1 - n / N) ** 2 + 0.02, i = Math.floor(rnd() * masts.length), m = masts[i]!, was = m.top, before = cost(i), step = face * (0.1 + 1.6 * (1 - n / N)); m.top = { x: was.x + (rnd() - 0.5) * step, y: was.y + (rnd() - 0.5) * step }; const d = cost(i) - before; if (d > 0 && rnd() > Math.exp(-d / heat)) m.top = was; }
    let sum = 0; masts.forEach((m, i) => { sum += own(m); for (let j = i + 1; j < masts.length; j++) sum += pair(m, masts[j]!); });
    if (sum < least) { least = sum; best = masts.map((m) => ({ ...m.top })); }
  }
  masts.forEach((m, i) => { m.top = best[i]!; });
  return masts;
}

/** Masts that cross, faces on faces, faces in front of another mast, faces or masts on the listener. */
export function tangles(masts: Mast[], you: P, face: number) {
  const t = { crossed: 0, touching: 0, hidden: 0, you: 0 };
  masts.forEach((a, i) => masts.forEach((b, j) => {
    if (j > i) { if (cross(a, b)) t.crossed++; for (const p of spots(a, face)) for (const q of spots(b, face)) if (Math.hypot(p.x - q.x, p.y - q.y) < face * 0.95) t.touching++; }
    if (j !== i) for (const p of spots(a, face)) if (reach(p, b) < face * 0.48) t.hidden++;
  }));
  for (const m of masts) if (reach(you, m) < face * 0.12 || spots(m, face).some((p) => Math.hypot(p.x - you.x, p.y - you.y) < face * 0.6)) t.you++;
  return t;
}
