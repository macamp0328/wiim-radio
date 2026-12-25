// Counts the tangles for every listener and width: node check.ts
import { type Kind, type Mast, type P, type Station, stand, tangles } from './towers.ts';
import { HIGH, PROJECTION as J } from './countryData.ts';
const AIR: [string, Kind, number][] = [['KUTX', 'guyed', 39], ['WFMU', 'hill', 24], ['KEXP', 'lattice', 38], ['WWOZ', 'roof', 56], ['WFMT', 'skyscraper', 55], ['WXYC', 'guyed', 23], ['The Current', 'guyed', 67], ['WKCR', 'skyscraper', 33], ['WUNC', 'guyed', 81], ['KXLU', 'roof', 13], ['WYEP', 'lattice', 39], ['WNCU', 'lattice', 50], ['104.5', 'hill', 34], ['WMSE', 'roof', 15], ['WXPN', 'guyed', 42], ['KALX', 'hill', 24], ['WNXP', 'lattice', 44], ['The Drop', 'hill', 20]];
const TOWN: Record<string, [number, number]> = { KUTX: [30.27, -97.74], WFMU: [40.73, -74.07], KEXP: [47.61, -122.33], WWOZ: [29.95, -90.07], WFMT: [41.88, -87.63], WXYC: [35.91, -79.06], 'The Current': [44.98, -93.27], WKCR: [40.81, -73.96], WUNC: [35.91, -79.06], KXLU: [34.05, -118.24], WYEP: [40.44, -80], WNCU: [35.99, -78.9], '104.5': [46.59, -112.04], WMSE: [43.04, -87.91], WXPN: [39.95, -75.17], KALX: [37.87, -122.27], WNXP: [36.16, -86.78], 'The Drop': [39.74, -104.99] };
const PLACES: Record<string, [number, number]> = { Atlanta: [33.7, -84.4], Denver: [39.7, -105], 'New York': [40.7, -74], Chicago: [41.9, -87.6], Austin: [30.3, -97.7], Boston: [42.36, -71.06], Raleigh: [35.78, -78.64], Seattle: [47.6, -122.3] };
const rad = Math.PI / 180, W = 1000;
const at = (lat: number, lon: number): P => { const r = Math.sqrt(J.c - 2 * J.n * Math.sin(lat * rad)) / J.n, t = J.n * (lon + 96) * rad; return { x: (r * Math.sin(t) - J.x0) * J.k, y: (-(J.r0 - r * Math.cos(t)) - J.y0) * J.k }; };
const all = AIR.map(([name, kind, km], i) => ({ name, kind, km, slot: i + 1 }));
const city = (s: any) => at(...TOWN[s.name]!);
function old(width: number, face: number, m: (p: P) => P, you: P): Mast[] {
  const air = (s: any) => [s.name, s.kind, s.km] as [string, Kind, number];
  const tall: Record<Kind, number> = { guyed: 1.95, lattice: 1.5, skyscraper: 2.1, hill: 1.35, roof: 1.2 };
    const b = all.map((s) => { const f = m(city(s)); const [, kind, km] = air(s); return { s, kind, km, up: tall[kind] * face, town: f, f: { ...f }, h: { x: f.x, y: f.y - tall[kind] * face } }; }).sort((a, c) => a.f.x - c.f.x || a.s.slot - c.s.slot);
    // WXYC and WUNC share one mast (the same registered tower): two faces on one arm
    const xyc = b.find((o) => o.s.name.startsWith('WXYC'))!, unc = b.find((o) => o.s.name.startsWith('WUNC'))!; unc.f = xyc.f;
    for (let r = 0; r < 40; r++) for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.f, B = b[j]!.f; if (A === B) continue; const dx = B.x - A.x, d = Math.hypot(dx, (B.y - A.y) * 1.5) || 0.1, gap = face * 0.34; if (d < gap) { const e = ((gap - d) / 2) * (dx >= 0 ? 1 : -1); A.x -= e; B.x += e; } }
    const ax = face * 1.05, ay = face * 1.08;
    const tie = () => { const x = (xyc.h.x + unc.h.x) / 2, y = (xyc.h.y + unc.h.y) / 2; xyc.h = { x: x - face * 0.56, y }; unc.h = { x: x + face * 0.56, y }; };
    for (let n = 0; n < 600; n++) {
      const pull = n < 520 ? 1 : 0;
      for (const o of b) { const tx = o === xyc ? o.f.x - face * 0.56 : o === unc ? o.f.x + face * 0.56 : o.f.x; o.h.x += (tx - o.h.x) * 0.07 * pull; o.h.y += (o.f.y - o.up - o.h.y) * (o.kind === 'skyscraper' ? 0.12 : 0.02) * pull; }
      for (let r = 0; r < 5; r++) {
        for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.h, B = b[j]!.h; const dx = (B.x - A.x) / ax, dy = (B.y - A.y) / ay, d = Math.hypot(dx, dy) || 0.01; if (d < 1) { const e = (1 - d) / d / 2; A.x -= dx * e * ax; A.y -= dy * e * ay; B.x += dx * e * ax; B.y += dy * e * ay; } }
        for (const o of b) { const dx = (o.h.x - you.x) / (face * 1.1), dy = (o.h.y - you.y) / (face * 1.15), d = Math.hypot(dx, dy) || 0.01; if (d < 1) { o.h.x += (dx / d) * (1 - d) * face; o.h.y -= Math.abs(dy / d) * (1 - d) * face; }
          o.h.y = Math.max(face * 0.75, Math.min(o.f.y - face * 0.95, o.h.y)); o.h.x = Math.max(face * 0.62, Math.min(width - face * 0.62, o.h.x)); }
        // and never in front of somebody else's building
        for (const o of b) for (const z of b) if (z.f !== o.f) for (const [up, wide] of (z.kind === 'skyscraper' ? [[0.3, 0.62], [0.95, 0.6]] : [[0.25, 0.6]]) as [number, number][]) { const dx = (o.h.x - z.f.x) / (face * wide), dy = (o.h.y - z.f.y + up * face) / (face * 0.72), d = Math.hypot(dx, dy) || 0.01; if (d < 1 && o.h.y < o.f.y) { o.h.y -= (1 - d) * face * 0.25; o.h.x += Math.sign(dx || 1) * (1 - d) * face * 0.06; } }
        tie();
      }
    }
    
  const list: Mast[] = b.filter((o) => o !== unc).map((o) => ({ f: o.f, top: o === xyc ? { x: (xyc.h.x + unc.h.x) / 2, y: o.h.y } : o.h, kind: o.kind, name: o.s.name, faces: o === xyc ? [{ id: 1, off: { x: -0.56, y: 0 } }, { id: 2, off: { x: 0.56, y: 0 } }] : [{ id: o.s.slot, off: { x: 0, y: 0 } }] }));
  return list;
}
const only = process.argv[2]?.split(',').map(Number);
for (const width of only ?? [304, 347, 383, 984]) for (const way of ['round 3', 'A', 'B'] as const) {
  const sum = { crossed: 0, touching: 0, hidden: 0, you: 0 }, face = way === 'round 3' ? Math.max(28, width * 0.066) : Math.max(25, width * 0.058), t0 = performance.now(); let worst = '', w = -1, high = 0, top = 0, tilt = 0;
  for (const [n, p] of Object.entries(PLACES)) {
    const height = width * 0.74, k = way === 'round 3' ? (width - 20) / W : (width - 14 - face * 0.95) / W, ground = height - HIGH * k * 0.7 - 14, m = (q: P): P => ({ x: 10 + q.x * k, y: ground + q.y * k * 0.7 }), you = m(at(...p));
    const masts = way === 'round 3' ? old(width, face, m, you) : stand(all.map((s): Station => ({ id: s.slot, name: s.name, town: m(city(s)), kind: s.kind })), you, face, width, way);
    for (const q of masts) { const h = (q.f.y - q.top.y) / face; high += h / masts.length / 8; top = Math.max(top, h); tilt = Math.max(tilt, Math.atan2(Math.abs(q.top.x - q.f.x), q.f.y - q.top.y) * 57.3); } const t = tangles(masts, you, face); let c = 0; for (const key of Object.keys(sum) as (keyof typeof sum)[]) { sum[key] += t[key]; c += t[key]; } if (c > w) { w = c; worst = `${n} ${c}`; }
  }
  console.log(String(width).padEnd(4), way.padEnd(8), JSON.stringify(sum), 'worst', worst, `height ${high.toFixed(2)} faces, tallest ${top.toFixed(2)}, steepest lean ${tilt.toFixed(0)} deg`, `${Math.round((performance.now() - t0) / 8)} ms each`);
}
