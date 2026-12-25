// Round 3: the country from official data (countryData.ts), nothing typed by hand.
import { COAST, HIGH, LAKES, LINES, PEAKS, PROJECTION as J, RIVERS, STATES } from './countryData';
export { HIGH, PEAKS, STATES };
export const W = 1000;
type P = { x: number; y: number };
type M = (p: P) => P;
const rad = Math.PI / 180;
export const at = (lat: number, lon: number): P => { const r = Math.sqrt(J.c - 2 * J.n * Math.sin(lat * rad)) / J.n, t = J.n * (lon + 96) * rad; return { x: (r * Math.sin(t) - J.x0) * J.k, y: (-(J.r0 - r * Math.cos(t)) - J.y0) * J.k }; };
/** Map units in a kilometre. */
export const KM = J.k / 6371;
const parse = (s: string) => s.split('\n').map((l) => l.split(' ').map((p) => { const [x, y] = p.split(',').map(Number); return { x: x!, y: y! }; }));
const draw = (ls: P[][], m: M, z = '') => ls.map((l) => l.map((p, i) => { const q = m(p); return `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }).join('') + z).join('');
const C = parse(COAST), L = parse(LINES), R = parse(RIVERS), K = parse(LAKES);
export const coastPath = (m: M) => draw(C, m, 'Z');
export const linesPath = (m: M) => draw(L, m);
export const riversPath = (m: M) => draw(R, m);
export const lakesPath = (m: M) => draw(K, m, 'Z');
// Great Salt Lake and Okeechobee lie wholly inside a state, so the land would hide them.
const INLAND = K.filter((l) => { const x = l.reduce((a, p) => a + p.x, 0) / l.length, y = l.reduce((a, p) => a + p.y, 0) / l.length; return x < 400 || y > 500; });
export const inlandPath = (m: M) => draw(INLAND, m, 'Z');
