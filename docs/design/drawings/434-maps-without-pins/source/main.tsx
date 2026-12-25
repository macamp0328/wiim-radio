import { type CSSProperties, StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { sampleSet } from '../api/fixtures/sets';
import { StationFace } from '../features/screensaver/faces/StationFace';
import { stationMark, stationStyle } from '../theme';
import { deckFonts } from '../theme/fonts';
import '../theme/theme.css';
import '../shell/shell.css';
import '../features/map/map.css';
import '../features/screensaver/screensaver.css';
import './proto.css';
import { type Kind, stand as arrange, tangles } from './towers';
import { at, coastPath, HIGH, KM, inlandPath, lakesPath, linesPath, PEAKS, riversPath, STATES, W } from './country';

type P = { x: number; y: number };
const PLACES: Record<string, { lat: number; lon: number }> = { Atlanta: { lat: 33.7, lon: -84.4 }, Denver: { lat: 39.7, lon: -105 }, 'New York': { lat: 40.7, lon: -74 }, Chicago: { lat: 41.9, lon: -87.6 }, Austin: { lat: 30.3, lon: -97.7 }, Boston: { lat: 42.36, lon: -71.06 } };
const q = new URLSearchParams(location.search);
const base = sampleSet('stopped').now.stations;
const drop = { ...base[0], slot: 18, name: 'The Drop 104.7', city: 'Denver', look: { ...base[0]!.look, hue: 109, lightness: 0.82, lat: 39.74, lon: -104.99, frequency: 104.7 } };
/**
 * How each station really broadcasts: `km` is the FCC's own figure for how far a clear signal reaches (its 60 dBu
 * contour, from the licensed power and antenna height; The Drop's height is not on file, so its is a guess).
 */
const AIR: [string, Kind, number][] = [['KUTX', 'guyed', 39], ['WFMU', 'hill', 24], ['KEXP', 'lattice', 38], ['WWOZ', 'roof', 56], ['WFMT', 'skyscraper', 55], ['WXYC', 'guyed', 23], ['The Current', 'guyed', 67], ['WKCR', 'skyscraper', 33], ['WUNC', 'guyed', 81], ['KXLU', 'roof', 13], ['WYEP', 'lattice', 39], ['WNCU', 'lattice', 50], ['104.5', 'hill', 34], ['WMSE', 'roof', 15], ['WXPN', 'guyed', 42], ['KALX', 'hill', 24], ['WNXP', 'lattice', 44], ['The Drop', 'hill', 20]];
const air = (s: any) => AIR.find(([n]) => s.name.startsWith(n))!;
const all = [...base, drop].map((s) => ({ ...s, badges: q.has('hats') ? [{ id: 'christmas', name: 'c', reason: '' }] : [] })) as any[];
const city = (s: any): P => at(s.look.lat, s.look.lon);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
type Props = { width: number; height: number; saver?: boolean; place: string; on: number | null; tune: (n: number | null) => void };

function Face({ s, x, y, size, on, tag, tune, style, cls = '', shift = 0 }: { shift?: number; s: any; x: number; y: number; size: number; on: boolean; tag?: string | null; tune: () => void; style?: CSSProperties; cls?: string }) {
  return (<button type="button" className={`map-chip ${cls}`} data-slot={s.slot} data-state={on ? 'playing' : 'idle'} aria-label={`${s.name}, ${s.city}`} style={{ ...stationStyle(s.look), left: x, top: y, '--face': `${size}px`, ...style } as CSSProperties} onClick={tune}>
    <span className="map-chip-face"><span className="map-chip-ring" /><StationFace station={s} singing={on} still={still} /></span>
    {tag ? <span className="map-chip-tag" style={shift ? { marginLeft: shift } : undefined}>{tag}</span> : null}</button>);
}
/** The listener: a glowing dot at the true spot. Amber like the page's own lamps; it takes a station's colour while one plays. */
function You({ p, size, live }: { p: P; size: number; live: any }) {
  return <span className="glow" role="img" aria-label="You are here" data-on={live ? true : undefined} style={{ ...(live ? stationStyle(live.look) : {}), left: p.x, top: p.y, '--dot': `${size}px` } as CSSProperties}><i /><i /><b /></span>;
}

/** What helps you know where you are: rivers, mountains and state letters, all faint. */
function Clues({ m, z = 1, letters = true }: { m: (p: P) => P; z?: number; letters?: boolean }) {
  return (<><path d={riversPath(m)} className="pr-river" style={{ strokeWidth: 1.6 * z }} /><path d={linesPath(m)} className="pr-lines" style={{ strokeWidth: 0.8 * Math.sqrt(z) }} />
    {PEAKS.filter(([x, y]) => z > 1.5 || (Math.round(y / 22 - 0.5) % 2 === 0 && Math.floor(x / 25) % 2 === 0)).map(([x, y]) => { const p = m({ x, y }), u = 3.4 * z; return <path key={`${x} ${y}`} className="pr-peak" style={{ strokeWidth: 0.9 * Math.sqrt(z) }} d={`M${p.x - u} ${p.y + u * 0.6}L${p.x} ${p.y - u * 0.7}L${p.x + u} ${p.y + u * 0.6}`} />; })}
    {letters ? STATES.map(([n, , x, y, room]) => { const p = m({ x, y }); return room * z > 11 ? <text key={n} x={p.x} y={p.y + 3 * z} className="pr-abbr" style={{ fontSize: 8.5 * z }}>{n}</text> : null; }) : null}</>);
}

/* ---- G. Atlas pins: a fine dot at the true spot, a hairline, and tidy callouts out at sea ---- */
function Atlas({ width, height, saver, place, on, tune }: Props) {
  const face = saver ? Math.max(28, width * 0.066) : 33;
  const gutter = face + 14, k = (width - gutter - 10) / W, oy = height - HIGH * k - (saver ? 14 : 44);
  const m = (p: P): P => ({ x: 6 + p.x * k, y: oy + p.y * k });
  const home = PLACES[place]!, youAt = m(at(home.lat, home.lon));
  const { pins } = useMemo(() => {
    const list = all.map((s) => ({ id: s.slot as number, s, f: m(city(s)), lon: s.look.lon as number }));
    const sea = list.filter((o) => o.lon > -79.5).sort((a, b) => a.f.y - b.f.y || a.id - b.id), land = list.filter((o) => o.lon <= -79.5);
    const step = Math.min((height - face * 1.3) / Math.max(1, sea.length - 1), face + (saver ? 6 : 15)), mid = sea.reduce((t, o) => t + o.f.y, 0) / Math.max(1, sea.length);
    const top = Math.max(face * 0.65, Math.min(height - face * 0.8 - step * (sea.length - 1), mid - (step * (sea.length - 1)) / 2));
    const out = new Map<number, { f: P; h: P; sea: boolean }>(); sea.forEach((o, i) => out.set(o.id, { f: o.f, h: { x: width - face * 0.55 - 2, y: top + i * step }, sea: true }));
    const dots = [...list.map((o) => o.f), youAt];
    const crowd = (o: (typeof land)[number]) => dots.reduce((t, d) => t + (Math.hypot(d.x - o.f.x, d.y - o.f.y) < face * 1.6 ? 1 : 0), 0);
    for (const o of [...land].sort((a, b) => crowd(b) - crowd(a) || a.f.y - b.f.y)) {
      let best = o.f, cost = 1e9;
      for (const L of saver ? [1, 1.3, 1.6, 2, 2.5] : [1.35, 1.6, 1.95, 2.4, 2.9]) for (const [ax, ay, c] of [[0, -1, 0], [-0.7, -0.7, 9], [0.7, -0.7, 9], [0, 1, 14], [-0.7, 0.7, 18], [0.7, 0.7, 18]] as const) {
        const h = { x: o.f.x + ax * L * face, y: o.f.y + ay * L * face * (ay > 0 ? 0.8 : 1) }; let z = c + L * 12;
        if (h.x < face * 0.55 || h.x > width - face * 1.65 || h.y < face * 0.6 || h.y > height - face * 0.8) z += 900;
        for (const g of out.values()) { const dx = Math.abs(h.x - g.h.x) / (face * 1.06), dy = Math.abs(h.y - g.h.y) / (face * (saver ? 1.1 : 1.32)); if (dx < 1 && dy < 1) z += 400 * (2 - dx - dy); }
        for (const d of dots) if (d !== o.f && Math.abs(d.x - h.x) < face * 0.62 && d.y - h.y > -face * 0.6 && d.y - h.y < face * (saver ? 0.66 : 0.98)) z += 300;
        for (const g of out.values()) if (!g.sea) for (const t of [0.25, 0.5, 0.75]) { const x = g.f.x + (g.h.x - g.f.x) * t, y = g.f.y + (g.h.y - g.f.y) * t; if (Math.abs(x - h.x) < face * 0.5 && Math.abs(y - h.y) < face * 0.6) z += 60; }
        if (z < cost) { cost = z; best = h; }
      }
      out.set(o.id, { f: o.f, h: best, sea: false });
    }
    return { pins: all.map((s) => ({ s, ...out.get(s.slot)! })) };
  }, [width, height, place]);
  const line = (o: { f: P; h: P; sea: boolean }) => o.sea ? `M${o.f.x} ${o.f.y}L${o.h.x - face * 0.5 - 12} ${o.h.y}H${o.h.x}` : `M${o.f.x} ${o.f.y}L${o.h.x} ${o.h.y}`;
  const live = pins.find((o) => o.s.slot === on), id = `g${saver ? 1 : 0}`, dot = saver ? Math.max(3.5, width * 0.0075) : 3.6;
  return (<div className="pr-stage" style={{ width, height }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={id}><path d={coastPath(m)} /></clipPath></defs>
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={`${saver ? 'pr-land pr-land-saver' : 'pr-land'} pr-fine`} /><path d={inlandPath(m)} className="pr-lake pr-inland" />
      <g clipPath={`url(#${id})`}><Clues m={m} z={saver ? 1 + width / 1400 : 1} />
        {live ? <g style={stationStyle(live.s.look)} className="pr-ripples">{[0, 1, 2].map((i) => <circle key={`${on}${i}`} cx={live.f.x} cy={live.f.y} r={width * 0.32} style={{ animationDelay: `${-i * 0.9}s` }} />)}</g> : null}</g>
      {live ? <g className="map-route pr-thin" data-state="playing" style={stationStyle(live.s.look)}>{['casing', 'signal'].map((c) => <path key={c} className={`map-route-${c}`} d={`M${live.f.x} ${live.f.y}Q${(live.f.x + youAt.x) / 2} ${Math.min(live.f.y, youAt.y) - Math.abs(live.f.x - youAt.x) * 0.16 - 10} ${youAt.x} ${youAt.y}`} />)}</g> : null}
      {pins.map((o, i) => <path key={i} d={line(o)} className="pr-hair" />)}
      {pins.map((o) => <circle key={o.s.slot} cx={o.f.x} cy={o.f.y} r={dot} fill={`oklch(0.78 0.17 ${o.s.look.hue})`} className="pr-dot" />)}
    </svg>
    <You p={youAt} size={13} live={live?.s} />
    {pins.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={o.s.slot === on ? face * 1.22 : face} on={o.s.slot === on} tag={saver ? null : stationMark(o.s.name)} tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
  </div>);
}

/* ---- Towers: every station on the kind of thing it really broadcasts from ---- */
function Towers({ width, height, place, on, tune, way }: Props & { way: 'A' | 'B' }) {
  // the country keeps a strip of sea on its right, so the East has somewhere to go
  const face = Math.max(25, width * 0.058), k = (width - 14 - face * 0.95) / W, tilt = 0.7;
  const ground = height - HIGH * k * tilt - 14;
  const m = (p: P): P => ({ x: 10 + p.x * k, y: ground + p.y * k * tilt });
  const you = m(at(PLACES[place]!.lat, PLACES[place]!.lon));
  const masts = useMemo(() => {
    const out = arrange(all.map((s) => ({ id: s.slot, name: s.name, town: m(city(s)), kind: air(s)[1] })), you, face, width, way);
    (window as any).tangles = { ...(window as any).tangles, [way]: tangles(out, you, face) };
    return out;
  }, [width, height, place, way]);
  const heads = masts.flatMap((o) => o.faces.map((q) => { const s = all.find((z) => z.slot === q.id)!; return { s, km: air(s)[2], town: m(city(s)), f: o.f, h: { x: o.top.x + q.off.x * face, y: o.top.y + q.off.y * face } }; }));
  const u = face / 40, sw = Math.max(1.3, 1.6 * u);
  const lattice = (f: P, h: P, w: number) => { const L = Math.hypot(h.x - f.x, h.y - f.y), n = Math.max(2, Math.round(L / (9 * u))); let d = `M${f.x - w} ${f.y}L${h.x} ${h.y}L${f.x + w} ${f.y}`; const X = (v: number, z: number) => `${f.x + (h.x - f.x) * v + z * w * (1 - v)} ${f.y + (h.y - f.y) * v}`; for (let i = 0; i < n; i++) { const t = i / n, v = (i + 1) / n; d += `M${X(t, -1)}L${X(v, 1)}M${X(t, 1)}L${X(v, -1)}`; } return d; };
  const line = { fill: 'none', stroke: 'var(--ink)', strokeWidth: sw, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  const solid = { stroke: 'var(--ink)', strokeWidth: sw * 1.25, strokeLinejoin: 'round' } as const;
  const stand = (o: (typeof masts)[number]) => {
    const { f, top: h } = o; const H = f.y - h.y; const mix = (t: number): P => ({ x: f.x + (h.x - f.x) * t, y: f.y + (h.y - f.y) * t });
    if (o.kind === 'guyed') {
      const w = 2.2 * u; const bands = 7; // a slim mast in bands, held up by wires
      return <>{[0.45, 0.8].flatMap((t, i) => [-1, 1].map((z) => { const p = mix(t); return <path key={`${t}${z}`} {...line} strokeWidth={sw * 0.6} d={`M${p.x} ${p.y}L${f.x + z * face * (0.3 + i * 0.17)} ${f.y + face * 0.05}`} />; }))}
        <path {...line} strokeWidth={w * 2 + sw} d={`M${f.x} ${f.y}L${h.x} ${h.y}`} />{Array.from({ length: bands }, (_, i) => { const a = mix((i + 0.25) / bands), b = mix((i + 0.72) / bands); return <path key={i} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="var(--key-cream)" strokeWidth={w * 1.5} />; })}
        {o.faces.length > 2 ? <path {...line} strokeWidth={sw * 2} d={`M${h.x} ${h.y}V${h.y - face * 0.7}`} /> : null}{o.faces.length > 1 ? <path {...line} strokeWidth={sw * 2} d={`M${h.x - face * 0.5} ${h.y + face * 0.25}L${h.x} ${h.y + face * 0.6}L${h.x + face * 0.5} ${h.y + face * 0.25}`} /> : null}</>;
    }
    if (o.kind === 'skyscraper') {
      const w = face * 0.19, t = Math.max(0.4, 1 - (face * 0.72) / H), r = f.y - H * t, chi = o.name.startsWith('WFMT'); const s1 = f.y - H * t * 0.55;
      return <>{o.faces.length > 1 ? <path {...line} strokeWidth={sw * 2} d={`M${h.x - face * 0.5} ${h.y + face * 0.25}L${h.x} ${h.y + face * 0.6}L${h.x + face * 0.5} ${h.y + face * 0.25}`} /> : null}{chi ? <path {...line} strokeWidth={sw * 1.5} d={`M${f.x - w * 0.42} ${r}L${h.x - w * 0.42} ${h.y}M${f.x + w * 0.42} ${r}L${h.x + w * 0.42} ${h.y}`} /> : <path {...line} strokeWidth={sw * 1.7} d={`M${f.x} ${r}L${h.x} ${h.y}`} />}
        <path {...solid} fill={chi ? 'var(--ink)' : 'var(--key-cream)'} d={chi ? `M${f.x - w} ${f.y}V${s1}H${f.x - w * 0.62}V${r}H${f.x + w * 0.62}V${s1 - H * 0.08}H${f.x + w}V${f.y}Z` : `M${f.x - w} ${f.y}V${s1}H${f.x - w * 0.66}V${(s1 + r) / 2}H${f.x - w * 0.34}V${r}H${f.x + w * 0.34}V${(s1 + r) / 2}H${f.x + w * 0.66}V${s1}H${f.x + w}V${f.y}Z`} />
        {Array.from({ length: Math.max(2, Math.floor((f.y - s1) / (6 * u))) }, (_, i) => [-0.45, 0.45].map((z) => <rect key={`${i}${z}`} x={f.x + z * w - 1.4 * u} y={s1 + (4 + i * 6) * u} width={2.8 * u} height={3 * u} fill={(i + (z > 0 ? 1 : 0)) % 3 === 0 ? 'var(--led-amber)' : chi ? 'var(--key-cream)' : 'var(--ink)'} />))}</>;
    }
    if (o.kind === 'hill') {
      const big = o.name.startsWith('104.5') || o.name.startsWith('The Drop'); const w = face * (big ? 0.46 : 0.36), y = f.y - face * (big ? 0.44 : 0.2);
      return <><path d={lattice({ x: f.x, y: y + 2 * u }, h, 3.4 * u)} {...line} />{big ? <><path {...solid} fill="color-mix(in srgb, var(--ink) 22%, var(--tray))" d={`M${f.x - w} ${f.y}L${f.x - w * 0.3} ${y + face * 0.12}L${f.x} ${y}L${f.x + w * 0.45} ${f.y - face * 0.18}L${f.x + w} ${f.y}Z`} /><path fill="var(--well-white)" d={`M${f.x} ${y + 1.5 * u}L${f.x - w * 0.24} ${y + face * 0.15}L${f.x - w * 0.05} ${y + face * 0.11}L${f.x + w * 0.1} ${y + face * 0.18}L${f.x + w * 0.24} ${y + face * 0.14}Z`} /></> : <path {...solid} fill="color-mix(in srgb, var(--ink) 22%, var(--tray))" d={`M${f.x - w} ${f.y}Q${f.x - w * 0.5} ${y} ${f.x} ${y}T${f.x + w} ${f.y}Z`} />}</>;
    }
    if (o.kind === 'roof') {
      const hi = face * (o.name.startsWith('WWOZ') ? 0.55 : 0.3), w = face * (o.name.startsWith('WWOZ') ? 0.17 : 0.27);
      return <><path {...line} strokeWidth={sw * 1.6} d={`M${f.x} ${f.y - hi}L${h.x} ${h.y}`} />{[0.34, 0.5].map((t) => { const p = { x: f.x + (h.x - f.x) * t, y: f.y - hi + (h.y - f.y + hi) * t }; return <path key={t} {...line} d={`M${p.x - 5 * u} ${p.y}H${p.x + 5 * u}`} />; })}
        <path {...solid} fill="var(--key-cream)" d={`M${f.x - w} ${f.y}V${f.y - hi}H${f.x + w}V${f.y}Z`} />{Array.from({ length: Math.floor(hi / (6.5 * u)) }, (_, r) => [-0.5, 0, 0.5].map((z, i) => <rect key={`${r}${z}`} x={f.x + z * w - 1.4 * u} y={f.y - hi + (3.4 + r * 6) * u} width={2.8 * u} height={2.8 * u} fill={(r + i) % 3 === 1 ? 'var(--led-amber)' : 'var(--ink)'} />))}</>;
    }
    return <path d={lattice(f, h, 4.6 * u)} {...line} />;
  };
  const live = heads.find((o) => o.s.slot === on), tip = you;
  return (<div className="pr-stage" style={{ width, height }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={`tw${way}`}><path d={coastPath(m)} /></clipPath></defs>
      <path d={coastPath((p) => { const z = m(p); return { x: z.x, y: z.y + 7 * u }; })} className="pr-cliff" />
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className="pr-land pr-land-saver pr-fine" /><path d={inlandPath(m)} className="pr-lake pr-inland" />
      <g clipPath={`url(#tw${way})`}><Clues m={m} z={Math.max(1, width / 560)} letters={false} />
        {heads.map((o) => <ellipse key={o.s.slot} cx={o.town.x} cy={o.town.y} rx={o.km * KM * k} ry={o.km * KM * k * tilt} fill={`oklch(0.78 0.16 ${o.s.look.hue})`} opacity=".5" />)}
        {live ? <g style={stationStyle(live.s.look)} className="pr-ripples">{[0, 1, 2].map((i) => <ellipse key={`${on}${i}`} cx={live.f.x} cy={live.f.y} rx={width * 0.3} ry={width * 0.3 * tilt} style={{ animationDelay: `${-i * 0.9}s` }} />)}</g> : null}</g>
      {[...masts].sort((a, b) => a.f.y - b.f.y).map((o) => <g key={o.name}>{stand(o)}</g>)}
      {live ? <g className="map-route pr-thin" data-state="playing" style={stationStyle(live.s.look)}>{['casing', 'signal'].map((c) => <path key={c} className={`map-route-${c}`} d={`M${live.h.x} ${live.h.y}Q${(live.h.x + tip.x) / 2} ${Math.min(live.h.y, tip.y) - Math.abs(live.h.x - tip.x) * 0.22 - 8} ${tip.x} ${tip.y}`} />)}</g> : null}
    </svg>
    <You p={you} size={Math.max(13, face * 0.36)} live={live?.s} />
    {heads.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={o.s.slot === on ? face * 1.28 : face} on={o.s.slot === on} tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
  </div>);
}

function App() {
  const [place, setPlace] = useState(q.get('at') ?? 'Atlanta');
  const [on, setOn] = useState<number | null>(q.get('on') ? Number(q.get('on')) : null);
  const room = document.documentElement.clientWidth, w = Math.min(room - 40, 420), sw = Math.min(room - 28, 1000);
  const only = q.get('only');
  const saver = (way: 'A' | 'B', title: string, say: string) => only && only !== way ? null : <><h2>{title}</h2><div className="pr-sun" style={{ width: sw }}><Towers saver width={sw - 16} height={(sw - 16) * 0.74} place={place} on={on} tune={setOn} way={way} /></div><p>{say}</p></>;
  return (<div className="pr-touch"><h1>Maps, round four</h1>
    <p>The East, untangled. Tap a face to play it (pretend, no sound). The glowing dot is you.</p>
    <div className="pr-pick">{Object.keys(PLACES).map((v) => <button type="button" key={v} aria-pressed={v === place} onClick={() => setPlace(v)}>{v}</button>)}</div>
    {saver('A', 'A. Room to stand', 'Every station keeps its own tower. Only WXYC and WUNC share one, as they really do.')}
    {saver('B', 'B. Neighbours share', 'New York shares one tower and North Carolina another. Tidier, but those two are made up.')}
    {only && only !== 'G' ? null : <><h2>Signal map: atlas pins, with the dot</h2><div className="pr-panel" style={{ width: w + 12 }}><Atlas width={w} height={372} place={place} on={on} tune={setOn} /></div></>}</div>);
}
void deckFonts().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
