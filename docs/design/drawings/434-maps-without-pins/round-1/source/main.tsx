import { type CSSProperties, StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { sampleSet } from '../api/fixtures/sets';
import { LAKE, MAP_WIDTH, OUTLINE_PATH } from '../features/map/geo';
import { StationFace } from '../features/screensaver/faces/StationFace';
import { stationMark, stationStyle } from '../theme';
import { deckFonts } from '../theme/fonts';
import '../theme/theme.css';
import '../shell/shell.css';
import '../features/map/map.css';
import '../features/screensaver/screensaver.css';
import './proto.css';
import { lean, settle, smooth, stretch } from './settle';

const PLACES: Record<string, { lat: number; lon: number; off?: boolean }> = {
  Atlanta: { lat: 33.7, lon: -84.4 }, Denver: { lat: 39.7, lon: -105 }, 'New York': { lat: 40.7, lon: -74 },
  Chicago: { lat: 41.9, lon: -87.6 }, Austin: { lat: 30.3, lon: -97.7 }, London: { lat: 51, lon: 0, off: true },
};
const q = new URLSearchParams(location.search);
const LOOKS = ['A', 'B', 'C'] as const;
type Look = (typeof LOOKS)[number];
const stations = sampleSet('stopped').now.stations.map((s) => ({ ...s, badges: q.has('hats') ? [{ id: 'christmas', name: 'c', reason: '' }] : [] })) as any[];

/** You: a little cream radio with its aerial up. */
function Radio({ on }: { on: boolean }) {
  return (
    <svg className="you-radio" viewBox="0 0 100 100" data-on={on || undefined}>
      <path d="M70 40L90 6" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="90" cy="7" r="7" fill="var(--ink)" />
      <path d="M26 40V28Q26 22 32 22H60Q66 22 66 28V40" fill="none" stroke="var(--ink)" strokeWidth="7" />
      <rect x="7" y="38" width="86" height="54" rx="13" fill="var(--key-cream)" stroke="var(--ink)" strokeWidth="7" />
      <circle cx="33" cy="65" r="15" fill="var(--ink)" />
      <circle cx="33" cy="65" r="5" fill="var(--key-cream)" />
      <rect x="56" y="52" width="27" height="12" rx="3" className="you-dial" stroke="var(--ink)" strokeWidth="4" />
      <circle cx="62" cy="78" r="5" fill="var(--ink)" /><circle cx="78" cy="78" r="5" fill="var(--ink)" />
    </svg>
  );
}

function Drawing({ look, place, width, saver, on, tune, strings }: { look: Look; place: string; width: number; saver?: boolean; on: number | null; tune: (n: number | null) => void; strings: boolean }) {
  const px = width / MAP_WIDTH; const unit = 1 / px;
  const face = saver ? Math.max(27, 0.092 * width) : 34;
  const home = PLACES[place]!;
  const H = look === 'A' ? 236 : saver ? 246 : 290;
  const TOP = look === 'A' ? -14 : saver ? -22 : -34;
  const { bodies, coast } = useMemo(() => {
    const half = (face / 2) * unit;
    const warp = look === 'A' ? undefined : lean(saver ? 1.1 : 1.3);
    const sites = [
      ...(look === 'A' ? [] : [{ id: 'new-england', lat: 43.6, lon: -71, size: 0.8 }]),
      ...stations.map((s) => ({ id: String(s.slot), lat: s.look.lat, lon: s.look.lon })),
      { id: 'you', lat: home.lat, lon: home.lon, ...(home.off ? { fixed: { x: MAP_WIDTH - 24, y: 190 } } : {}) },
    ];
    const film = settle(sites, {
      across: (face + (look === 'A' ? 5 : 8)) * unit, down: (face + (saver ? (look === 'A' ? 4 : 8) : 13)) * unit,
      edge: { l: half + 3, r: half + 3, t: TOP + half + 7, b: TOP + H - half - 14 * unit },
    }, warp, on !== null && look !== 'A' ? { id: String(on), by: 1.35 } : undefined);
    return { bodies: film.at(-1)!, coast: look !== 'A' ? smooth(stretch(film, half + (saver ? 4.5 : 6), ['new-england', ...(home.off ? ['you'] : [])], warp)) : OUTLINE_PATH };
  }, [look, home, face, unit, saver, H, on]);
  const at = new Map(bodies.map((b) => [b.id, b]));
  const you = at.get('you')!;
  const r = face * unit;
  const tip = look === 'C' ? you.at : { x: you.at.x + r * 0.4, y: you.at.y - r * 0.43 };
  const live = stations.find((s) => s.slot === on);
  const string = (s: any) => { const b = at.get(String(s.slot))!.at; const sag = Math.hypot(b.x - tip.x, b.y - tip.y) * 0.06; return `M${b.x} ${b.y}Q${(b.x + tip.x) / 2} ${(b.y + tip.y) / 2 + sag} ${tip.x} ${tip.y}`; };
  const pct = (b: { x: number; y: number }): CSSProperties => ({ left: `${(b.x / MAP_WIDTH) * 100}%`, top: `${((b.y - TOP) / H) * 100}%` });
  const tail = (b: (typeof bodies)[number]) => {
    const dx = b.city.x - b.at.x, dy = b.city.y - b.at.y; const d = Math.hypot(dx, dy) || 1; const w = r * 0.2;
    return `M${b.at.x - (dy / d) * w} ${b.at.y + (dx / d) * w}L${b.city.x} ${b.city.y}L${b.at.x + (dy / d) * w} ${b.at.y - (dx / d) * w}Z`;
  };
  return (
    <div className={saver ? 'pr-stage pr-saver' : 'pr-stage'} style={{ width, height: H * px }}>
      <svg viewBox={`0 ${TOP} ${MAP_WIDTH} ${H}`} className="pr-svg">
        <defs><clipPath id={`c${look}${saver}`}><path d={coast} /></clipPath></defs>
        <path style={{ d: `path('${coast}')` } as any} className={`pr-coast ${saver ? 'saver-land' : 'map-land'}`} />
        {saver ? <path style={{ d: `path('${coast}')` } as any} className="pr-coast saver-coast" /> : null}
        <ellipse className="map-lake" {...LAKE} style={{ display: 'none' }} />
        {live ? <g clipPath={`url(#c${look}${saver})`} style={stationStyle(live.look)}><g className="map-rings"><circle cx={at.get(String(on))!.at.x} cy={at.get(String(on))!.at.y} r={24} /><circle cx={at.get(String(on))!.at.x} cy={at.get(String(on))!.at.y} r={24} /></g></g> : null}
        {strings && !saver && look !== 'C' ? stations.map((s) => <path key={s.slot} className="map-faint" stroke={`oklch(0.55 0.16 ${s.look.hue})`} d={string(s)} />) : null}
        {live ? <g className="map-route" data-state="playing" style={stationStyle(live.look)}><path className="map-route-casing" d={string(live)} /><path className="map-route-signal" d={string(live)} /></g> : null}
        {home.off ? <path className="map-land" transform={`translate(${you.at.x} ${you.at.y + r * 0.45})`} d="M-24 2L-17 -5L-4 -7L11 -6L23 -1L18 5L2 7L-15 6Z" /> : null}
        {false ? bodies.filter((b) => !(b.id === 'you' && home.off)).map((b) => <g key={b.id}><path d={tail(b)} fill="var(--ink)" stroke="var(--ink)" strokeWidth={1.5} strokeLinejoin="round" /></g>) : null}
      </svg>
      <span className="you" style={{ ...pct(you.at), '--face': `${face}px` } as CSSProperties}>{look === 'C' ? null : <Radio on={on !== null} />}<span className={`map-chip-tag you-tag${look === 'C' ? ' you-only' : ''}`}>You</span></span>
      {stations.map((s) => (
        <button type="button" key={s.slot} className="map-chip" data-state={s.slot === on ? 'playing' : 'idle'} aria-label={s.name}
          style={{ ...stationStyle(s.look), ...pct(at.get(String(s.slot))!.at), '--face': `${s.slot === on ? face * 1.35 : face}px` } as CSSProperties} onClick={() => tune(s.slot === on ? null : s.slot)}>
          <span className="map-chip-face"><span className="map-chip-ring" /><StationFace station={s} singing={s.slot === on} still={false} /></span>
          {saver ? null : <span className="map-chip-tag">{stationMark(s.name)}</span>}
        </button>
      ))}
    </div>
  );
}

function App() {
  const [look, setLook] = useState<Look>((q.get('look') as Look) ?? 'B');
  const [place, setPlace] = useState(q.get('at') ?? 'Atlanta');
  const [on, setOn] = useState<number | null>(q.get('on') ? Number(q.get('on')) : null);
  const [strings, setStrings] = useState(q.get('strings') !== '0');
  if (q.has('sheet')) {
    return (
      <div className="pr-sheet">
        {LOOKS.map((l) => <div key={l} className="pr-col"><b>{l}</b>
          <div className="pr-panel"><Drawing look={l} place={place} width={366} on={null} tune={() => {}} strings={strings} /></div>
          <div className="pr-panel"><Drawing look={l} place={place} width={366} on={3} tune={() => {}} strings={strings} /></div>
          <div className="pr-sun"><Drawing look={l} place={place} width={560} saver on={q.has('hats') ? null : 13} tune={() => {}} strings={strings} /></div></div>)}
      </div>
    );
  }
  const pick = (name: string, all: readonly string[], now: string, set: (v: any) => void, words?: Record<string, string>) => (
    <div className="pr-pick"><span>{name}</span>{all.map((v) => <button type="button" key={v} aria-pressed={v === now} onClick={() => set(v)}>{words?.[v] ?? v}</button>)}</div>
  );
  const w = Math.min(window.innerWidth - 40, 420); const sw = Math.min(window.innerWidth - 28, 760);
  return (
    <div className="pr-touch">
      <h1>The maps, without pins</h1>
      <p>Tap a face to play it (pretend, no sound). Tap it again to stop.</p>
      {pick('Map', LOOKS, look, setLook, { A: 'A. Real coast', B: 'B. Stretchy coast', C: 'C. Barest' })}
      {pick('You are in', Object.keys(PLACES), place, setPlace)}
      {pick('Strings', ['On', 'Off'], strings ? 'On' : 'Off', (v) => setStrings(v === 'On'))}
      <h2>Signal map</h2>
      <div className="pr-panel" style={{ width: w + 12 }}><Drawing look={look} place={place} width={w} on={on} tune={setOn} strings={strings} /></div>
      <h2>Screensaver</h2>
      <div className="pr-sun" style={{ width: sw }}><Drawing look={look} place={place} width={sw - 16} saver on={on} tune={setOn} strings={strings} /></div>
    </div>
  );
}
void deckFonts().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
