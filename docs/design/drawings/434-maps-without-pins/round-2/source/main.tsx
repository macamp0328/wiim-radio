import { type CSSProperties, type PointerEvent, StrictMode, useEffect, useMemo, useRef, useState } from 'react';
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
import { ABBR, at, coastPath, HIGH, lakesPath, linesPath, MILE, NAMES, PEAKS, riversPath, W } from './country';

type P = { x: number; y: number };
const PLACES: Record<string, { lat: number; lon: number }> = { Atlanta: { lat: 33.7, lon: -84.4 }, Denver: { lat: 39.7, lon: -105 }, 'New York': { lat: 40.7, lon: -74 }, Chicago: { lat: 41.9, lon: -87.6 }, Austin: { lat: 30.3, lon: -97.7 } };
const q = new URLSearchParams(location.search);
const all = sampleSet('stopped').now.stations.map((s) => ({ ...s, badges: q.has('hats') ? [{ id: 'christmas', name: 'c', reason: '' }] : [] })) as any[];
const city = (s: any): P => at(s.look.lat, s.look.lon);
const town = (s: any) => String(s.city ?? '').split(',')[0];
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
    {PEAKS.map(([o, a]) => { const p = m(at(a, o)), u = 4 * z; return <path key={`${o}${a}`} className="pr-peak" style={{ strokeWidth: 0.9 * Math.sqrt(z) }} d={`M${p.x - u} ${p.y + u * 0.6}L${p.x} ${p.y - u * 0.7}L${p.x + u} ${p.y + u * 0.6}M${p.x + u * 0.5} ${p.y - u * 0.05}L${p.x + u * 0.95} ${p.y - u * 0.5}L${p.x + u * 1.9} ${p.y + u * 0.6}`} />; })}
    {letters ? ABBR.map(([n, o, a]) => { const p = m(at(a, o)); return <text key={n} x={p.x} y={p.y + 3} className="pr-abbr">{n}</text>; }) : null}</>);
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
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={`${saver ? 'pr-land pr-land-saver' : 'pr-land'} pr-fine`} />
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

/* ---- D. Towers: the pin and line become a radio mast, standing in its real town ---- */
function Towers({ width, height, saver, place, on, tune }: Props) {
  const face = saver ? Math.max(28, width * 0.068) : 33;
  const k = (width - 20) / W, tilt = saver ? 0.66 : 0.78;
  const ground = height - HIGH * k * tilt - (saver ? 14 : 20);
  const m = (p: P): P => ({ x: 10 + p.x * k, y: ground + p.y * k * tilt });
  const you = m(at(PLACES[place]!.lat, PLACES[place]!.lon));
  const heads = useMemo(() => {
    const up = face * (saver ? 1.5 : 1.9);
    const b = all.map((s, i) => { const f = m(city(s)); return { s, f: { x: f.x + Math.sin(i * 2.4) * 1.5, y: f.y }, h: { x: f.x + Math.sin(i * 2.4) * 2, y: f.y - up + Math.cos(i * 2.4) } }; }).sort((a, c) => a.f.x - c.f.x || a.s.slot - c.s.slot);
    // two masts in one town stand side by side
    for (let r = 0; r < 40; r++) for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.f, B = b[j]!.f; const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy * 1.6) || 0.1, gap = face * 0.24; if (d < gap) { const e = (gap - d) / 2; const w = dx >= 0 ? 1 : -1; A.x -= e * w; B.x += e * w; } }
    const ax = face + 4, ay = face + (saver ? 4 : 12);
    for (let n = 0; n < 500; n++) {
      const pull = n < 380 ? 1 : 0;
      for (const o of b) { o.h.x += (o.f.x - o.h.x) * 0.03 * pull; o.h.y += (o.f.y - up - o.h.y) * 0.02 * pull; }
      for (let r = 0; r < 5; r++) {
        for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.h, B = b[j]!.h; const dx = (B.x - A.x) / ax, dy = (B.y - A.y) / ay, d = Math.hypot(dx, dy) || 0.01; if (d < 1) { const e = (1 - d) / d / 2; A.x -= dx * e * ax; A.y -= dy * e * ay; B.x += dx * e * ax; B.y += dy * e * ay; } }
        for (const o of b) { // never on your radio, never lower than its own foot
          const dx = (o.h.x - you.x) / (face * 1.1), dy = (o.h.y - you.y) / (face * 1.15), d = Math.hypot(dx, dy) || 0.01; if (d < 1) { o.h.x += (dx / d) * (1 - d) * face; o.h.y -= Math.abs(dy / d) * (1 - d) * face; }
          o.h.y = Math.max(face * 0.72, Math.min(o.f.y - face * 0.85, o.h.y)); o.h.x = Math.max(face * 0.62, Math.min(width - face * 0.62, o.h.x)); }
      }
    }
    return b;
  }, [width, height, place]);
  const mast = (f: P, h: P) => {
    const w = face * 0.11, L = Math.hypot(h.x - f.x, h.y - f.y), n = Math.max(2, Math.round(L / 8)); let d = `M${f.x - w} ${f.y}L${h.x} ${h.y}L${f.x + w} ${f.y}`;
    for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, X = (v: number, z: number) => `${f.x + (h.x - f.x) * v + z * w * (1 - v)} ${f.y + (h.y - f.y) * v}`; d += `M${X(t, -1)}L${X(u, 1)}M${X(t, 1)}L${X(u, -1)}`; }
    return d;
  };
  const live = heads.find((o) => o.s.slot === on);
  const id = `t${saver ? 1 : 0}`;
  const tip = { x: you.x + face * 0.42, y: you.y - face * 0.55 };
  return (<div className="pr-stage" style={{ width, height }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={id}><path d={coastPath(m)} /></clipPath></defs>
      <path d={coastPath((p) => { const z = m(p); return { x: z.x, y: z.y + (saver ? 8 : 6) }; })} className="pr-cliff" />
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={saver ? 'pr-land pr-land-saver' : 'pr-land'} />
      <g clipPath={`url(#${id})`}><Clues m={m} z={saver ? 1.3 : 1} letters={false} />
        {heads.map((o) => <ellipse key={o.s.slot} cx={o.f.x} cy={o.f.y} rx={60 * MILE * k} ry={60 * MILE * k * tilt} fill={`oklch(0.78 0.16 ${o.s.look.hue})`} opacity=".55" />)}
        {live ? <g style={stationStyle(live.s.look)} className="pr-ripples">{[0, 1, 2].map((i) => <ellipse key={`${on}${i}`} cx={live.f.x} cy={live.f.y} rx={width * 0.3} ry={width * 0.3 * tilt} style={{ animationDelay: `${-i * 0.9}s` }} />)}</g> : null}</g>
      {[...heads].sort((a, b) => a.f.y - b.f.y).map((o) => <path key={o.s.slot} d={mast(o.f, o.h)} className="pr-mast" />)}
      {live ? <g className="map-route" data-state="playing" style={stationStyle(live.s.look)}>{['casing', 'signal'].map((c) => <path key={c} className={`map-route-${c}`} d={`M${live.h.x} ${live.h.y}Q${(live.h.x + tip.x) / 2} ${Math.min(live.h.y, tip.y) - Math.abs(live.h.x - tip.x) * 0.22 - 8} ${tip.x} ${tip.y}`} />)}</g> : null}
    </svg>
    <You p={you} size={face} on={on !== null} />
    {heads.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={o.s.slot === on ? face * 1.3 : face} on={o.s.slot === on} tag={saver ? null : stationMark(o.s.name)} tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
  </div>);
}

/* ---- E. Road trip: the country is bigger than the window, and you drive ---- */
const TOUR = ['KEXP', '104.5', 'The Current', 'WMSE', 'WFMT', 'WYEP', 'WKCR', 'WXPN', 'WUNC', 'WNXP', 'WWOZ', 'KUTX', 'KXLU', 'KALX'];
function Trip({ width, height, saver, place, on, tune }: Props) {
  const zoom = saver ? 2.1 : 3.4, k = (width * zoom) / W, face = saver ? Math.max(38, width * 0.085) : 46;
  const m = (p: P): P => ({ x: p.x * k, y: p.y * k });
  const home = m(at(PLACES[place]!.lat, PLACES[place]!.lon));
  const spots = useMemo(() => {
    const b = all.map((s, i) => { const f = m(city(s)); return { s, f, h: { x: f.x + Math.cos(i * 2.4), y: f.y + Math.sin(i * 2.4) } }; });
    for (let n = 0; n < 300; n++) { for (const o of b) { o.h.x += (o.f.x - o.h.x) * 0.03; o.h.y += (o.f.y - o.h.y) * 0.03; }
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.h, B = b[j]!.h, ax = face * 1.12, ay = face * 1.42; const dx = (B.x - A.x) / ax, dy = (B.y - A.y) / ay, d = Math.hypot(dx, dy) || 0.01; if (d < 1) { const e = (1 - d) / d / 2; A.x -= dx * e * ax; A.y -= dy * e * ay; B.x += dx * e * ax; B.y += dy * e * ay; } } }
    return b; }, [width]);
  const world = useRef<HTMLDivElement>(null), frame = useRef<SVGRectElement>(null), car = useRef<HTMLSpanElement>(null);
  const cam = useRef({ ...home }), vel = useRef<P>({ x: 0, y: 0 }), goal = useRef<P | null>(null), held = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const park = { x: home.x, y: home.y + (spots.some((o) => Math.hypot(o.h.x - home.x, o.h.y - home.y) < face) ? face * 1.35 : 0) };
  useEffect(() => { goal.current = { ...park }; if (still) cam.current = { ...park }; }, [place]);
  useEffect(() => { const s = spots.find((o) => o.s.slot === on); if (s) goal.current = { x: s.h.x, y: s.h.y + face * 1.2 }; }, [on]);
  useEffect(() => {
    let raf = 0, stop = 0, wait = 0, last = 0;
    const tick = (t: number) => {
      const dt = Math.min(50, t - last || 16); last = t;
      if (saver && !on && !goal.current && !still) { wait += dt; if (wait > 1800) { wait = 0; const s = spots.find((o) => o.s.name.startsWith(TOUR[stop++ % TOUR.length]!)); if (s) goal.current = { x: s.h.x, y: s.h.y + face * 1.1 }; } }
      if (goal.current && !held.current) { const g = goal.current, dx = g.x - cam.current.x, dy = g.y - cam.current.y, d = Math.hypot(dx, dy); const top = saver ? 0.09 * dt : 1.1 * dt; const go = still ? d : Math.min(d, Math.max(0.4, Math.min(top, d * 0.09))); if (d < 0.8) goal.current = null; else { cam.current.x += (dx / d) * go; cam.current.y += (dy / d) * go; vel.current = { x: (dx / d) * go, y: 0 }; } }
      else if (!held.current) { cam.current.x += vel.current.x; cam.current.y += vel.current.y; vel.current.x *= 0.93; vel.current.y *= 0.93; }
      cam.current.x = Math.max(0, Math.min(W * k, cam.current.x)); cam.current.y = Math.max(0, Math.min(HIGH * k, cam.current.y));
      const c = cam.current; if (world.current) world.current.style.transform = `translate(${width / 2 - c.x}px, ${height / 2 - c.y}px)`;
      frame.current?.setAttribute('x', String((c.x - width / 2) / k)); frame.current?.setAttribute('y', String((c.y - height / 2) / k));
      if (car.current && Math.abs(vel.current.x) > 0.3) car.current.dataset.way = vel.current.x > 0 ? 'east' : 'west';
      if (car.current) car.current.dataset.go = Math.hypot(vel.current.x, vel.current.y) > 0.3 ? 'true' : 'false';
      for (const o of spots) { const el = world.current?.querySelector<HTMLElement>(`[data-slot="${o.s.slot}"]`); if (el) { const near = Math.max(0, 1 - Math.hypot(o.h.x - c.x, o.h.y - c.y) / (Math.min(width, height) * 0.62)); el.style.setProperty('--near', String(near)); el.dataset.near = near > 0.35 ? 'true' : 'false'; } }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [spots, on, width, height]);
  const down = (e: PointerEvent) => { held.current = { x: e.clientX, y: e.clientY, moved: false }; };
  const move = (e: PointerEvent) => { const h = held.current; if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y; if (!h.moved && Math.hypot(dx, dy) < 6) return; if (!h.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); h.moved = true; goal.current = null; cam.current.x -= dx; cam.current.y -= dy; vel.current = { x: -dx, y: -dy }; h.x = e.clientX; h.y = e.clientY; };
  const up = () => { held.current = null; };
  const id = `r${saver ? 1 : 0}`, mini = 104;
  return (<div className="pr-stage pr-trip" data-saver={saver || undefined} style={{ width, height }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div className="pr-world" ref={world}>
      <svg width={W * k} height={HIGH * k} viewBox={`0 0 ${W * k} ${HIGH * k}`} className="pr-big">
        <defs><clipPath id={id}><path d={coastPath(m)} /></clipPath></defs>
        <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={saver ? 'pr-land pr-land-saver' : 'pr-land'} />
        <g clipPath={`url(#${id})`}><Clues m={m} z={saver ? 2 : 2.6} letters={false} />
          {spots.map((o) => <g key={o.s.slot} className="pr-reach" data-on={o.s.slot === on || undefined} style={{ color: `oklch(0.78 0.16 ${o.s.look.hue})` }}>{[60, 40, 20].map((r) => <circle key={r} cx={o.f.x} cy={o.f.y} r={r * MILE * k} />)}</g>)}</g>
        {NAMES.map(([n, o, a]) => { const p = m(at(a, o)); return <text key={n} x={p.x} y={p.y} className="pr-state">{n}</text>; })}
      </svg>
      {spots.map((o) => <Face key={o.s.slot} s={o.s} x={o.h.x} y={o.h.y} size={face} on={o.s.slot === on} tag={`${stationMark(o.s.name)} · ${town(o.s)}`} cls="pr-near" tune={() => tune(o.s.slot === on ? null : o.s.slot)} />)}
    </div>
    <span className="pr-car" ref={car} data-way="east"><svg viewBox="0 0 120 80"><path d="M88 26L104 2" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" /><circle cx="104" cy="4" r="5" fill="var(--ink)" /><path d="M8 62V44Q8 37 16 36L30 34L42 17Q45 13 51 13H78Q84 13 87 18L96 34L107 37Q114 39 114 46V62Z" fill="var(--key-cream)" stroke="var(--ink)" strokeWidth="6" strokeLinejoin="round" /><path d="M42 34L50 21H62V34ZM69 34V21H78L86 34Z" fill="var(--ink)" /><circle cx="109" cy="47" r="4" fill="var(--led-amber)" /><g className="pr-wheel"><circle cx="33" cy="63" r="12" fill="var(--ink)" /><circle cx="33" cy="63" r="4" fill="var(--key-cream)" /></g><g className="pr-wheel"><circle cx="88" cy="63" r="12" fill="var(--ink)" /><circle cx="88" cy="63" r="4" fill="var(--key-cream)" /></g></svg></span>
    <svg className="pr-mini" width={mini} height={(mini * HIGH) / W + 8} viewBox={`-30 -30 ${W + 60} ${HIGH + 60}`} onPointerDown={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); goal.current = { x: (((e.clientX - b.left) / b.width) * (W + 60) - 30) * k, y: (((e.clientY - b.top) / b.height) * (HIGH + 60) - 30) * k }; }}>
      <path d={coastPath((p) => p)} />{all.map((s) => { const p = city(s); return <circle key={s.slot} cx={p.x} cy={p.y} r="24" fill={`oklch(0.7 0.17 ${s.look.hue})`} />; })}
      <rect ref={frame} width={width / k} height={height / k} /></svg>
  </div>);
}

/* ---- F. Signals: the most reduced. Only the signals, at their true size and place ---- */
function Signals({ width, height, saver, place, on, tune }: Props) {
  const k = (width - 16) / W, oy = (height - HIGH * k) / 2;
  const m = (p: P): P => ({ x: 8 + p.x * k, y: oy + p.y * k });
  const you = m(at(PLACES[place]!.lat, PLACES[place]!.lon));
  const r = 60 * MILE * k, dot = saver ? Math.max(5, width * 0.011) : 5.5;
  const spots = useMemo(() => { const b = all.map((s, i) => { const f = m(city(s)); return { s, f, h: { x: f.x + Math.cos(i * 2.4) * 0.5, y: f.y + Math.sin(i * 2.4) * 0.5 } }; });
    for (let n = 0; n < 200; n++) for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i]!.h, B = b[j]!.h, g = dot * 2.3, dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01; if (d < g) { const e = (g - d) / d / 2; A.x -= dx * e; A.y -= dy * e; B.x += dx * e; B.y += dy * e; } }
    return b; }, [width, height]);
  const [peek, setPeek] = useState<number | null>(null); const [turn, setTurn] = useState(2);
  useEffect(() => { if (still) return; const t = setInterval(() => setTurn((n) => n + 1), saver ? 2600 : 2200); return () => clearInterval(t); }, []);
  const near = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = spots[0]!, d = 1e9; for (const o of spots) { const z = Math.hypot(o.h.x - x, o.h.y - y); if (z < d) { d = z; best = o; } } return d < 60 ? best.s.slot : null; };
  const face = saver ? Math.max(40, width * 0.105) : 50;
  const shown = [...new Set([on, peek ?? (still ? null : spots[(turn * 5) % spots.length]!.s.slot)].filter((n) => n !== null))] as number[];
  const live = spots.find((o) => o.s.slot === on); const id = `s${saver ? 1 : 0}`;
  return (<div className="pr-stage pr-signals" style={{ width, height }} onPointerDown={(e) => setPeek(near(e))} onPointerMove={(e) => setPeek(near(e))} onPointerLeave={() => setPeek(null)} onClick={() => { if (peek !== null) tune(peek === on ? null : peek); }}>
    <svg className="pr-svg" viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={id}><path d={coastPath(m)} /></clipPath></defs>
      <path d={lakesPath(m)} className="pr-lake" /><path d={coastPath(m)} className={saver ? 'pr-land pr-land-saver' : 'pr-land'} />
      <g clipPath={`url(#${id})`}><Clues m={m} z={saver ? 1.3 : 1} letters={true} />
        {spots.map((o) => <circle key={o.s.slot} cx={o.f.x} cy={o.f.y} r={r * 1.5} fill={`oklch(0.78 0.16 ${o.s.look.hue})`} opacity=".45" />)}
        {live ? <g className="pr-ripples" style={stationStyle(live.s.look)}>{[0, 1, 2, 3].map((i) => <circle key={`${on}${i}`} cx={live.f.x} cy={live.f.y} r={width * 0.95} style={{ animationDelay: `${-i * 0.9}s`, animationDuration: '3.6s' }} />)}</g> : null}</g>
      {spots.map((o) => <circle key={o.s.slot} cx={o.h.x} cy={o.h.y} r={dot} fill={`oklch(0.78 0.17 ${o.s.look.hue})`} stroke="var(--ink)" strokeWidth={saver ? 3 : 2} />)}
    </svg>
    <You p={you} size={saver ? face * 0.62 : 30} on={on !== null} />
    {shown.map((n) => { const o = spots.find((z) => z.s.slot === n)!; return <Face key={n} s={o.s} x={Math.max(face * 0.6, Math.min(width - face * 0.6, o.h.x))} shift={Math.max(0, 62 - o.h.x) - Math.max(0, o.h.x - width + 62)} y={Math.max(face * 0.6, o.h.y - (n === on ? 0 : face * 0.45))} size={face} on={n === on} tag={`${stationMark(o.s.name)} · ${town(o.s)}`} cls="pr-pop" tune={() => {}} />; })}
  </div>);
}

const LOOKS = { D: Towers, E: Trip, F: Signals, G: Atlas } as const;
type Look = keyof typeof LOOKS;
const ORDER: Look[] = ['G', 'E', 'D', 'F'];
const WORDS: Record<Look, [string, string]> = {
  D: ['D. Towers', 'Every station is a radio mast in its real town. The pool on the ground is about how far FM reaches: 60 miles.'],
  E: ['E. Road trip', 'Drag to drive. Stations come up as you get close, and fade behind you. The small map jumps you across.'],
  G: ['G. Atlas pins', 'Your pins, done finer: a small dot at the true spot, a hairline, and the crowded East lined up neatly out at sea.'],
  F: ['F. Signals', 'Just the signals, in their real places. Slide a finger over them to meet the stations.'],
};
function App() {
  const [look, setLook] = useState<Look>((q.get('look') as Look) ?? 'G');
  const [place, setPlace] = useState(q.get('at') ?? 'Atlanta');
  const [on, setOn] = useState<number | null>(q.get('on') ? Number(q.get('on')) : null);
  const w = Math.min(document.documentElement.clientWidth - 40, 420), sw = Math.min(document.documentElement.clientWidth - 28, 760);
  const Map = LOOKS[look]; const pick = (all: string[], now: string, set: (v: any) => void, words = (v: string) => v) => <div className="pr-pick">{all.map((v) => <button type="button" key={v} aria-pressed={v === now} onClick={() => set(v)}>{words(v)}</button>)}</div>;
  return (<div className="pr-touch"><h1>Maps, round two</h1>
    {pick(ORDER, look, setLook, (v) => WORDS[v as Look][0])}
    <p>{WORDS[look][1]} Tap a face to play it (pretend, no sound).</p>
    <h2>Signal map</h2><div className="pr-panel" style={{ width: w + 12 }}><Map key={`${look}m`} width={w} height={{ D: 380, E: 400, F: 300, G: 372 }[look]} place={place} on={on} tune={setOn} /></div>
    <h2>Screensaver</h2><div className="pr-sun" style={{ width: sw }}><Map key={`${look}s`} saver width={sw - 16} height={(sw - 16) * (look === 'D' ? 0.8 : look === 'G' ? 0.7 : 0.66)} place={place} on={on} tune={setOn} /></div>
    <h2>You are in</h2>{pick(Object.keys(PLACES), place, setPlace)}</div>);
}
void deckFonts().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
