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
import { at, coastPath, HIGH, KM, inlandPath, lakesPath, linesPath, PEAKS, riversPath, STATES, W } from './country';

type P = { x: number; y: number };
const PLACES: Record<string, { lat: number; lon: number }> = { Atlanta: { lat: 33.7, lon: -84.4 }, Denver: { lat: 39.7, lon: -105 }, 'New York': { lat: 40.7, lon: -74 }, Chicago: { lat: 41.9, lon: -87.6 }, Austin: { lat: 30.3, lon: -97.7 } };
const q = new URLSearchParams(location.search);
const base = sampleSet('stopped').now.stations;
const drop = { ...base[0], slot: 18, name: 'The Drop 104.7', city: 'Denver', look: { ...base[0]!.look, hue: 109, lightness: 0.82, lat: 39.74, lon: -104.99, frequency: 104.7 } };
/**
 * How each station really broadcasts: `km` is the FCC's own figure for how far a clear signal reaches (its 60 dBu
 * contour, from the licensed power and antenna height; The Drop's height is not on file, so its is a guess).
 */
type Kind = 'lattice' | 'guyed' | 'skyscraper' | 'hill' | 'roof';
const AIR: [string, Kind, number][] = [['KUTX', 'guyed', 39], ['WFMU', 'hill', 24], ['KEXP', 'lattice', 38], ['WWOZ', 'roof', 56], ['WFMT', 'skyscraper', 55], ['WXYC', 'guyed', 23], ['The Current', 'guyed', 67], ['WKCR', 'skyscraper', 33], ['WUNC', 'guyed', 81], ['KXLU', 'roof', 13], ['WYEP', 'lattice', 39], ['WNCU', 'lattice', 50], ['104.5', 'hill', 34], ['WMSE', 'roof', 15], ['WXPN', 'guyed', 42], ['KALX', 'hill', 24], ['WNXP', 'lattice', 44], ['The Drop', 'hill', 20]];
const air = (s: any) => AIR.find(([n]) => s.name.startsWith(n))!;
const all = [...base, drop].map((s) => ({ ...s, badges: q.has('hats') ? [{ id: 'christmas', name: 'c', reason: '' }] : [] })) as any[];
const city = (s: any): P => at(s.look.lat, s.look.lon);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
type Props = { width: number; height: number; saver?: boolean; place: string; on: number | null; tune: (n: number | null) => void };

function Radio({ on }: { on: boolean }) {
  return (<svg className="you-radio" viewBox="0 0 100 100" data-on={on || undefined}>
    <path d="M70 40L90 6" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" /><circle cx="90" cy="7" r="7" fill="var(--ink)" />
    <path d="M26 40V28Q26 22 32 22H60Q66 22 66 28V40" fill="none" stroke="var(--ink)" strokeWidth="7" />
    <rect x="7" y="38" width="86" height="54" rx="13" fill="var(--key-cream)" stroke="var(--ink)" strokeWidth="7" />
    <circle cx="33" cy="65" r="15" fill="var(--ink)" /><circle cx="33" cy="65" r="5" fill="var(--key-cream)" />
    <rect x="56" y="52" width="27" height="12" rx="3" className="you-dial" stroke="var(--ink)" strokeWidth="4" />
    <circle cx="62" cy="78" r="5" fill="var(--ink)" /><circle cx="78" cy="78" r="5" fill="var(--ink)" /></svg>);
}
function Face({ s, x, y, size, on, tag, tune, style, cls = '', shift = 0 }: { shift?: number; s: any; x: number; y: number; size: number; on: boolean; tag?: string | null; tune: () => void; style?: CSSProperties; cls?: string }) {
  return (<button type="button" className={`map-chip ${cls}`} data-slot={s.slot} data-state={on ? 'playing' : 'idle'} aria-label={`${s.name}, ${s.city}`} style={{ ...stationStyle(s.look), left: x, top: y, '--face': `${size}px`, ...style } as CSSProperties} onClick={tune}>
    <span className="map-chip-face"><span className="map-chip-ring" /><StationFace station={s} singing={on} still={still} /></span>
    {tag ? <span className="map-chip-tag" style={shift ? { marginLeft: shift } : undefined}>{tag}</span> : null}</button>);
}
function You({ p, size, on }: { p: P; size: number; on: boolean }) {
  return <span className="you" style={{ left: p.x, top: p.y, '--face': `${size}px` } as CSSProperties}><Radio on={on} /><span className="map-chip-tag you-tag">You</span></span>;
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
  const { pins, you } = useMemo(() => {
    const list = [...all.map((s) => ({ id: s.slot as number, s, f: m(city(s)), lon: s.look.lon as number })), { id: 0, s: null as any, f: youAt, lon: home.lon }];
    const sea = list.filter((o) => o.lon > -79.5).sort((a, b) => a.f.y - b.f.y || a.id - b.id), land = list.filter((o) => o.lon <= -79.5);
    const step = Math.min((height - face * 1.3) / Math.max(1, sea.length - 1), face + (saver ? 6 : 15)), mid = sea.reduce((t, o) => t + o.f.y, 0) / Math.max(1, sea.length);
    const top = Math.max(face * 0.65, Math.min(height - face * 0.8 - step * (sea.length - 1), mid - (step * (sea.length - 1)) / 2));
    const out = new Map<number, { f: P; h: P; sea: boolean }>(); sea.forEach((o, i) => out.set(o.id, { f: o.f, h: { x: width - face * 0.55 - 2, y: top + i * step }, sea: true }));
    const dots = list.map((o) => o.f);
    const crowd = (o: (typeof land)[number]) => dots.reduce((t, d) => t + (Math.hypot(d.x - o.f.x, d.y - o.f.y) < face * 1.6 ? 1 : 0), 0);
    for (const o of [...land].sort((a, b) => (b.id === 0 ? 1 : 0) - (a.id === 0 ? 1 : 0) || crowd(b) - crowd(a) || a.f.y - b.f.y)) {
      let best = o.f, cost = 1e9;
      for (const L of o.id === 0 ? [0, 1.1, 1.5, 2, 2.6] : saver ? [1, 1.3, 1.6, 2, 2.5] : [1.35, 1.6, 1.95, 2.4, 2.9]) for (const [ax, ay, c] of [[0, -1, 0], [-0.7, -0.7, 9], [0.7, -0.7, 9], [0, 1, 14], [-0.7, 0.7, 18], [0.7, 0.7, 18]] as const) {
        const h = { x: o.f.x + ax * L * face, y: o.f.y + ay * L * face * (ay > 0 ? 0.8 : 1) }; let z = c + L * 12;
        if (h.x < face * 0.55 || h.x > width - face * 1.65 || h.y < face * 0.6 || h.y > height - face * 0.8) z += 900;
        for (const g of out.values()) { const dx = Math.abs(h.x - g.h.x) / (face * 1.06), dy = Math.abs(h.y - g.h.y) / (face * (saver ? 1.1 : 1.32)); if (dx < 1 && dy < 1) z += 400 * (2 - dx - dy); }
        for (const d of dots) if (d !== o.f && Math.abs(d.x - h.x) < face * 0.62 && d.y - h.y > -face * 0.6 && d.y - h.y < face * (saver && o.id ? 0.66 : 0.98)) z += 300;
        for (const g of out.values()) if (!g.sea) for (const t of [0.25, 0.5, 0.75]) { const x = g.f.x + (g.h.x - g.f.x) * t, y = g.f.y + (g.h.y - g.f.y) * t; if (Math.abs(x - h.x) < face * 0.5 && Math.abs(y - h.y) < face * 0.6) z += 60; }
        if (z < cost) { cost = z; best = h; }
      }
      out.set(o.id, { f: o.f, h: best, sea: false });
    }
    return { pins: all.map((s) => ({ s, ...out.get(s.slot)! })), you: out.get(0)! };
  }, [width, height, place]);
  const line = (o: { f: P; h: P; sea: boolean }) => o.sea ? `M${o.f.x} ${o.f.y}L${o.h.x - face * 0.5 - 12} ${o.h.y}H${o.h.x}` : `M${o.f.x} ${o.f.y}L${o.h.x} ${o.h.y}`;
  const live = pins.find((o) => o.s.slot === on), id = `g${saver ? 1 : 0}`, dot = saver ? Math.max(3.5, width * 0.0075) : 3.6;
  return (<div className="pr-stage" style={{ width, height }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={id}><path d={coastPath(m)} /></clipPath></defs>
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={`${saver ? 'pr-land pr-land-saver' : 'pr-land'} pr-fine`} /><path d={inlandPath(m)} className="pr-lake pr-inland" />
      <g clipPath={`url(#${id})`}><Clues m={m} z={saver ? 1 + width / 1400 : 1} />
        {live ? <g style={stationStyle(live.s.look)} className="pr-ripples">{[0, 1, 2].map((i) => <circle key={`${on}${i}`} cx={live.f.x} cy={live.f.y} r={width * 0.32} style={{ animationDelay: `${-i * 0.9}s` }} />)}</g> : null}</g>
      {live ? <g className="map-route pr-thin" data-state="playing" style={stationStyle(live.s.look)}>{['casing', 'signal'].map((c) => <path key={c} className={`map-route-${c}`} d={`M${live.f.x} ${live.f.y}Q${(live.f.x + you.f.x) / 2} ${Math.min(live.f.y, you.f.y) - Math.abs(live.f.x - you.f.x) * 0.16 - 10} ${you.f.x} ${you.f.y}`} />)}</g> : null}
      {[...pins, you].map((o, i) => <path key={i} d={line(o)} className="pr-hair" />)}
      {pins.map((o) => <circle key={o.s.slot} cx={o.f.x} cy={o.f.y} r={dot} fill={`oklch(0.78 0.17 ${o.s.look.hue})`} className="pr-dot" />)}
      <circle cx={you.f.x} cy={you.f.y} r={dot} className="pr-dot" fill="var(--ink)" />
    </svg>
    <You p={you.h} size={face * 0.95} on={on !== null} />
    {pins.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={o.s.slot === on ? face * 1.22 : face} on={o.s.slot === on} tag={saver ? null : stationMark(o.s.name)} tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
  </div>);
}

/* ---- Towers: every station on the kind of thing it really broadcasts from ---- */
function Towers({ width, height, place, on, tune }: Props) {
  const face = Math.max(28, width * 0.066), k = (width - 20) / W, tilt = 0.7;
  const ground = height - HIGH * k * tilt - 14;
  const m = (p: P): P => ({ x: 10 + p.x * k, y: ground + p.y * k * tilt });
  const you = m(at(PLACES[place]!.lat, PLACES[place]!.lon));
  const heads = useMemo(() => {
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
    return b.map((o) => ({ ...o, top: o === xyc || o === unc ? { x: (xyc.h.x + unc.h.x) / 2, y: o.h.y } : o.h }));
  }, [width, height, place]);
  const u = face / 40, sw = Math.max(1.3, 1.6 * u);
  const lattice = (f: P, h: P, w: number) => { const L = Math.hypot(h.x - f.x, h.y - f.y), n = Math.max(2, Math.round(L / (9 * u))); let d = `M${f.x - w} ${f.y}L${h.x} ${h.y}L${f.x + w} ${f.y}`; const X = (v: number, z: number) => `${f.x + (h.x - f.x) * v + z * w * (1 - v)} ${f.y + (h.y - f.y) * v}`; for (let i = 0; i < n; i++) { const t = i / n, v = (i + 1) / n; d += `M${X(t, -1)}L${X(v, 1)}M${X(t, 1)}L${X(v, -1)}`; } return d; };
  const line = { fill: 'none', stroke: 'var(--ink)', strokeWidth: sw, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  const solid = { stroke: 'var(--ink)', strokeWidth: sw * 1.25, strokeLinejoin: 'round' } as const;
  const stand = (o: (typeof heads)[number]) => {
    const { f, top: h } = o; const H = f.y - h.y; const mix = (t: number): P => ({ x: f.x + (h.x - f.x) * t, y: f.y + (h.y - f.y) * t });
    if (o.kind === 'guyed') {
      const w = 2.2 * u; const bands = 7; // a slim mast in bands, held up by wires
      return <>{[0.45, 0.8].flatMap((t, i) => [-1, 1].map((z) => { const p = mix(t); return <path key={`${t}${z}`} {...line} strokeWidth={sw * 0.6} d={`M${p.x} ${p.y}L${f.x + z * face * (0.3 + i * 0.17)} ${f.y + face * 0.05}`} />; }))}
        <path {...line} strokeWidth={w * 2 + sw} d={`M${f.x} ${f.y}L${h.x} ${h.y}`} />{Array.from({ length: bands }, (_, i) => { const a = mix((i + 0.25) / bands), b = mix((i + 0.72) / bands); return <path key={i} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="var(--key-cream)" strokeWidth={w * 1.5} />; })}
        {o.s.name.startsWith('WXYC') ? <path {...line} strokeWidth={sw * 2} d={`M${h.x - face * 0.5} ${h.y + face * 0.25}L${h.x} ${h.y + face * 0.6}L${h.x + face * 0.5} ${h.y + face * 0.25}`} /> : null}</>;
    }
    if (o.kind === 'skyscraper') {
      const w = face * 0.19, t = Math.max(0.42, 1 - (face * 1.02) / H), r = f.y - H * t, chi = o.s.name.startsWith('WFMT'); const s1 = f.y - H * t * 0.55;
      return <>{chi ? <path {...line} strokeWidth={sw * 1.5} d={`M${f.x - w * 0.42} ${r}L${h.x - w * 0.42} ${h.y}M${f.x + w * 0.42} ${r}L${h.x + w * 0.42} ${h.y}`} /> : <path {...line} strokeWidth={sw * 1.7} d={`M${f.x} ${r}L${h.x} ${h.y}`} />}
        <path {...solid} fill={chi ? 'var(--ink)' : 'var(--key-cream)'} d={chi ? `M${f.x - w} ${f.y}V${s1}H${f.x - w * 0.62}V${r}H${f.x + w * 0.62}V${s1 - H * 0.08}H${f.x + w}V${f.y}Z` : `M${f.x - w} ${f.y}V${s1}H${f.x - w * 0.66}V${(s1 + r) / 2}H${f.x - w * 0.34}V${r}H${f.x + w * 0.34}V${(s1 + r) / 2}H${f.x + w * 0.66}V${s1}H${f.x + w}V${f.y}Z`} />
        {Array.from({ length: Math.max(2, Math.floor((f.y - s1) / (6 * u))) }, (_, i) => [-0.45, 0.45].map((z) => <rect key={`${i}${z}`} x={f.x + z * w - 1.4 * u} y={s1 + (4 + i * 6) * u} width={2.8 * u} height={3 * u} fill={(i + (z > 0 ? 1 : 0)) % 3 === 0 ? 'var(--led-amber)' : chi ? 'var(--key-cream)' : 'var(--ink)'} />))}</>;
    }
    if (o.kind === 'hill') {
      const big = o.s.name.startsWith('104.5') || o.s.name.startsWith('The Drop'); const w = face * (big ? 0.46 : 0.36), y = f.y - face * (big ? 0.44 : 0.2);
      return <><path d={lattice({ x: f.x, y: y + 2 * u }, h, 3.4 * u)} {...line} />{big ? <><path {...solid} fill="color-mix(in srgb, var(--ink) 22%, var(--tray))" d={`M${f.x - w} ${f.y}L${f.x - w * 0.3} ${y + face * 0.12}L${f.x} ${y}L${f.x + w * 0.45} ${f.y - face * 0.18}L${f.x + w} ${f.y}Z`} /><path fill="var(--well-white)" d={`M${f.x} ${y + 1.5 * u}L${f.x - w * 0.24} ${y + face * 0.15}L${f.x - w * 0.05} ${y + face * 0.11}L${f.x + w * 0.1} ${y + face * 0.18}L${f.x + w * 0.24} ${y + face * 0.14}Z`} /></> : <path {...solid} fill="color-mix(in srgb, var(--ink) 22%, var(--tray))" d={`M${f.x - w} ${f.y}Q${f.x - w * 0.5} ${y} ${f.x} ${y}T${f.x + w} ${f.y}Z`} />}</>;
    }
    if (o.kind === 'roof') {
      const hi = face * (o.s.name.startsWith('WWOZ') ? 0.55 : 0.3), w = face * (o.s.name.startsWith('WWOZ') ? 0.17 : 0.27);
      return <><path {...line} strokeWidth={sw * 1.6} d={`M${f.x} ${f.y - hi}L${h.x} ${h.y}`} />{[0.34, 0.5].map((t) => { const p = { x: f.x + (h.x - f.x) * t, y: f.y - hi + (h.y - f.y + hi) * t }; return <path key={t} {...line} d={`M${p.x - 5 * u} ${p.y}H${p.x + 5 * u}`} />; })}
        <path {...solid} fill="var(--key-cream)" d={`M${f.x - w} ${f.y}V${f.y - hi}H${f.x + w}V${f.y}Z`} />{Array.from({ length: Math.floor(hi / (6.5 * u)) }, (_, r) => [-0.5, 0, 0.5].map((z, i) => <rect key={`${r}${z}`} x={f.x + z * w - 1.4 * u} y={f.y - hi + (3.4 + r * 6) * u} width={2.8 * u} height={2.8 * u} fill={(r + i) % 3 === 1 ? 'var(--led-amber)' : 'var(--ink)'} />))}</>;
    }
    return <path d={lattice(f, h, 4.6 * u)} {...line} />;
  };
  const live = heads.find((o) => o.s.slot === on), tip = { x: you.x + face * 0.42, y: you.y - face * 0.55 };
  return (<div className="pr-stage" style={{ width, height }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id="tw"><path d={coastPath(m)} /></clipPath></defs>
      <path d={coastPath((p) => { const z = m(p); return { x: z.x, y: z.y + 7 * u }; })} className="pr-cliff" />
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className="pr-land pr-land-saver pr-fine" /><path d={inlandPath(m)} className="pr-lake pr-inland" />
      <g clipPath="url(#tw)"><Clues m={m} z={Math.max(1, width / 560)} letters={false} />
        {heads.map((o) => <ellipse key={o.s.slot} cx={o.town.x} cy={o.town.y} rx={o.km * KM * k} ry={o.km * KM * k * tilt} fill={`oklch(0.78 0.16 ${o.s.look.hue})`} opacity=".5" />)}
        {live ? <g style={stationStyle(live.s.look)} className="pr-ripples">{[0, 1, 2].map((i) => <ellipse key={`${on}${i}`} cx={live.f.x} cy={live.f.y} rx={width * 0.3} ry={width * 0.3 * tilt} style={{ animationDelay: `${-i * 0.9}s` }} />)}</g> : null}</g>
      {[...heads].filter((o) => !o.s.name.startsWith('WUNC')).sort((a, b) => a.f.y - b.f.y).map((o) => <g key={o.s.slot}>{stand(o)}</g>)}
      {live ? <g className="map-route pr-thin" data-state="playing" style={stationStyle(live.s.look)}>{['casing', 'signal'].map((c) => <path key={c} className={`map-route-${c}`} d={`M${live.h.x} ${live.h.y}Q${(live.h.x + tip.x) / 2} ${Math.min(live.h.y, tip.y) - Math.abs(live.h.x - tip.x) * 0.22 - 8} ${tip.x} ${tip.y}`} />)}</g> : null}
    </svg>
    <You p={you} size={face} on={on !== null} />
    {heads.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={o.s.slot === on ? face * 1.28 : face} on={o.s.slot === on} tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
  </div>);
}

function App() {
  const [place, setPlace] = useState(q.get('at') ?? 'Atlanta');
  const [on, setOn] = useState<number | null>(q.get('on') ? Number(q.get('on')) : null);
  const room = document.documentElement.clientWidth, w = Math.min(room - 40, 420), sw = Math.min(room - 28, 1000);
  return (<div className="pr-touch"><h1>Maps, round three</h1>
    <p>Tap a face to play it (pretend, no sound). The country is drawn from official Census data.</p>
    <div className="pr-pick">{Object.keys(PLACES).map((v) => <button type="button" key={v} aria-pressed={v === place} onClick={() => setPlace(v)}>{v}</button>)}</div>
    <h2>Screensaver: towers</h2><div className="pr-sun" style={{ width: sw }}><Towers saver width={sw - 16} height={(sw - 16) * 0.74} place={place} on={on} tune={setOn} /></div>
    <p>The pool under each tower is about how far its FM signal really reaches, by the FCC's figures.</p>
    <h2>Signal map: atlas pins</h2><div className="pr-panel" style={{ width: w + 12 }}><Atlas width={w} height={372} place={place} on={on} tune={setOn} /></div></div>);
}
void deckFonts().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
