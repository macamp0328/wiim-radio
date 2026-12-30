// The rough version of the road trip (#437): one country, one small car, four ways of driving it. Silent, and driving never
// changes what is on: only the labelled key does.

// How it feels. Change a number here and build again.
const FEEL = {
  across: 125, // miles across the screen close up
  top: 330, // pixels a second at full lean
  lean: 90, // pixels of pull for full speed
  rest: 9, // pixels a finger may tremble before the car goes
  weight: 0.11, // seconds the car takes to answer
  glideOn: 0.32, // seconds flicked land takes to settle
  brake: 0.14, // seconds a let-go car takes to stop
  dive: 420, // ms down
  rise: 900, // ms back up
  linger: 750, // ms it stays down after the finger has gone and the car has stopped
  hop: 300, // ms for the car to jump to where you touched
  lens: 112, // pixels, half the lens
  light: false, // leave out the small roads during a dive, should a phone need it
  offshore: 25, // miles out to sea before the car turns along the coast
  wake: 1.5, // times a station's reach at which its face starts to rise
};
const MILE = 1.609344;
const COUNTRY = { x: 2301, y: 1454, wide: 4602, high: 2908 };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const land = makeLand(PACK);
let net = null;
const roads = () => (net ??= makeRoads(land.raw));

const WAYS = {
  dive: { note: 'Touch the country.', lead: true },
  close: { note: 'The small map hops.', lead: false },
  lens: { note: 'Your finger is the car.' },
  road: { note: 'It keeps to the roads.', lead: true },
};

const stations = STATIONS.map((s) => ({
  ...s,
  x: s.at[0],
  y: s.at[1],
  short: s.name.replace(/^104\.5 /, '').replace(/ \d+\.\d$/, ''),
  dial: s.name.match(/\d+\.\d/)?.[0] ?? '',
  pic: {},
})).sort((a, b) => b.reach - a.reach);
const hue = (s, l, c, a = 1) => `oklch(${l} ${c} ${s.hue} / ${a})`;

// ---- the faces, as pictures a canvas can draw at any size
function picture(s, pose) {
  const svg = s[pose].match(/<svg[\s\S]*<\/svg>/)[0].replace('<svg viewBox="0 0 100 100"', '<svg xmlns="http://www.w3.org/2000/svg" width="248" height="248" viewBox="-12 -12 124 124"');
  const css = `:root{--ink:#2a1a2e;--face-line:7px}${FACE_CSS} *{animation:none!important}`;
  const img = new Image();
  return new Promise((done) => {
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 248;
      c.getContext('2d').drawImage(img, 0, 0, 248, 248);
      s.pic[pose] = c;
      done();
    };
    img.onerror = done;
    img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('>', `><style>${css.replaceAll('<', '')}</style>`))}`;
  });
}

// ---- where everything is
const canvas = el('map');
const ctx = canvas.getContext('2d', { alpha: false });
let way = 'dive';
let lead = true;
let wide = 0;
let high = 0;
let dpr = 1;
let onAir = null;
let dirty = true;
const car = { x: HOME[0] + 6, y: HOME[1] + 9, turn: -0.9, vx: 0, vy: 0, speed: 0 };
/** 0 is the whole country, 1 is close up; everything the camera does comes from this one number and the car. */
let depth = 0;
let glide = null; // { from, to, at, ms }
let hop = null; // { x, y, at }: where the car jumped from
let finger = null;
let quietSince = 0;
let lens = 0; // how far open
let lensAt = null;
let track = null; // on roads: { e, s, plan, ux, uy }
let little = null; // the small map's picture
const LITTLE = { w: 112, h: 74, x: 0, y: 10 };

const nearZ = () => wide / (FEEL.across * MILE);
const farZ = () => wide / (COUNTRY.wide * 1.03);
const mid = () => ({ x: wide / 2, y: high / 2 });
function camera() {
  const [zf, zn] = [farZ(), nearZ()];
  const z = zf * (zn / zf) ** depth;
  const k = (1 / zf - 1 / z) / (1 / zf - 1 / zn);
  return { x: COUNTRY.x + (car.x - COUNTRY.x) * k, y: COUNTRY.y + (car.y - COUNTRY.y) * k, z };
}
const toLand = (px, py, cam = camera()) => ({ x: cam.x + (px - mid().x) / cam.z, y: cam.y + (py - mid().y) / cam.z });
// ---- land and sea
const shore = land.raw.coast.map((l) => land.thin(l, 3)).filter((l) => l.length > 12).sort((a, b) => b.length - a.length).slice(0, 40);
function onLand(x, y) {
  let inside = false;
  for (const l of shore) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      if (l[i + 1] > y !== l[i + 3] > y && x < ((l[i + 2] - l[i]) * (y - l[i + 1])) / (l[i + 3] - l[i + 1]) + l[i]) inside = !inside;
    }
  }
  return inside;
}
/** The nearest land in one of 16 directions, no further than `most` km: { x, y }, or null. */
function landBy(x, y, most, step = 20) {
  if (onLand(x, y)) return { x, y };
  for (let d = step; d <= most; d += step) for (let i = 0; i < 16; i++) {
    const [px, py] = [x + Math.cos((i * Math.PI) / 8) * d, y + Math.sin((i * Math.PI) / 8) * d];
    if (onLand(px, py)) return { x: px, y: py };
  }
  return null;
}
/** Moves the car. Bays and sounds can be crossed, but far out there is nothing to hear, so it slides along the coast. */
function drive(dx, dy) {
  const out = FEEL.offshore * MILE;
  for (const [mx, my] of [[dx, dy], [dx, 0], [0, dy]]) {
    const [x, y] = [clamp(car.x + mx, 0, COUNTRY.wide), clamp(car.y + my, 0, COUNTRY.high)];
    if ((mx || my) && landBy(x, y, out)) { car.x = x; car.y = y; return true; }
  }
  return false;
}
const far = (s) => Math.hypot(s.x - car.x, s.y - car.y);

function goDepth(to, ms) {
  if (glide?.to === to || (!glide && depth === to)) return;
  if (still) { depth = to; glide = null; } else glide = { from: depth, to, at: performance.now(), ms: Math.max(120, ms * Math.abs(to - depth)) };
  dirty = true;
}
function putCar(x, y, now = performance.now()) {
  hop = still ? null : { x: car.x, y: car.y, at: now };
  const to = landBy(clamp(x, 0, COUNTRY.wide), clamp(y, 0, COUNTRY.high), 3000) ?? car;
  car.x = to.x;
  car.y = to.y;
  car.vx = car.vy = car.speed = 0;
  if (way === 'road') onRoad();
  dirty = true;
}
function onRoad() {
  track = roads().nearest(car.x, car.y);
  const p = roads().at(track.e, track.s);
  car.x = p.x;
  car.y = p.y;
  track.plan = null;
}

// ---- who is in reach
let main = null;
function inReach() {
  const here = stations.filter((s) => far(s) <= s.reach);
  // The nearest mast wins; between two on one mast, the smaller station, which you will lose first. The one that is up stays
  // up until another is clearly nearer, so that the key does not flicker half way between two.
  here.sort((a, b) => (Math.abs(far(a) - far(b)) < 3 ? a.reach - b.reach : far(a) - far(b)));
  if (main && here.includes(main) && here[0] !== main && far(main) - far(here[0]) < 2 && Math.abs(far(main) - far(here[0])) >= 0.01) {
    here.splice(here.indexOf(main), 1);
    here.unshift(main);
  }
  main = here[0] ?? null;
  return here;
}
const WINDS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const miles = (km) => { const m = Math.round(km / MILE); return m < 1 ? 'right here' : `${m} mile${m === 1 ? '' : 's'}`; };
let said = '';
function tellKeys() {
  const here = inReach();
  const next = here.length ? null : [...stations].sort((a, b) => far(a) - far(b))[0];
  const where = main ? `${main.city}, ${miles(far(main))}` : `Nearest: ${next.short}, ${Math.round(far(next) / MILE)} miles ${WINDS[(Math.round(Math.atan2(next.y - car.y, next.x - car.x) / (Math.PI / 4)) + 8) % 8]}`;
  const name = main ? `Tune ${main.short} ${main.dial}`.trim() : 'Nobody in reach';
  if (el('tune-where').textContent !== where) el('tune-where').textContent = where;
  const now = here.map((s) => s.slot).join();
  if (now === said && el('tune-name').textContent === name) return;
  said = now;
  el('tune-name').textContent = name;
  el('tune').classList.toggle('near', !!main);
  if (main) { el('tune').style.setProperty('--h', main.hue); el('tune-face').innerHTML = main.sing; }
  el('others').replaceChildren(...here.slice(1, 3).map((s) => {
    const b = document.createElement('button');
    b.style.setProperty('--h', s.hue);
    b.setAttribute('aria-label', `Tune ${s.name}`);
    b.innerHTML = `<span class="f">${s.rest}</span><span class="t">${s.short}</span>`;
    b.onclick = () => tune(s);
    return b;
  }));
}
function tune(s) { onAir = s; tellAir(); dirty = true; }
function tellAir() { el('on-air').innerHTML = onAir ? `On air: <b>${onAir.name}</b> (silent here)` : 'Nothing is on. Only the key below tunes.'; }
el('tune').onclick = () => main && tune(main);

// ---- drawing
function pools(c, z) {
  for (const s of stations) {
    const r = Math.max(s.reach, 3 / z);
    c.beginPath();
    c.arc(s.x, s.y, r, 0, 7);
    c.fillStyle = hue(s, 0.82, 0.14, 0.42);
    c.fill();
    c.lineWidth = 2 / z;
    c.strokeStyle = hue(s, 0.6, 0.16, 0.8);
    if (s.reach * z > 5) c.stroke();
  }
}
const inPixels = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

/** Under one another, the upper one's name needs room too. */
const near = (a, b) => Math.abs(a.y - b.y) > Math.abs(a.x - b.x);
/** Faces in screen places that keep clear of each other and of the car, each over the dot of its city. */
function faces(list, keep, between) {
  for (let turn = 0; turn < 14; turn++) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (const b of [...list.slice(i + 1), ...keep]) {
        const dx = a.x - b.x || (i % 2 ? 0.5 : -0.5);
        const dy = a.y - b.y || 0.1;
        const d = Math.hypot(dx, dy);
        const room = (a.size + b.size) / 2 + (a.tag && near(a, b) ? 17 : 3);
        if (d >= room) continue;
        const push = (room - d) / d / (b.fixed ? 1 : 2);
        a.x += dx * push;
        a.y += dy * push;
        if (!b.fixed) { b.x -= dx * push; b.y -= dy * push; }
      }
      a.x = clamp(a.x, a.size / 2 + 2, wide - a.size / 2 - 2);
    }
  }
  ctx.lineCap = 'round';
  for (const f of list) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(f.dot.x, f.dot.y);
    ctx.lineTo(f.x, f.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(f.dot.x, f.dot.y, 3, 0, 7);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  between?.();
  for (const f of list) drawFace(f.s, f.x, f.y, f.size, f.sing);
  for (const f of list) if (f.tag > 0.35) tag(f.s.short, f.x, f.y + f.size / 2 + 3, 13);
}
function drawFace(s, x, y, size, sing) {
  const pic = s.pic[sing ? 'sing' : 'rest'];
  const big = size * 1.24;
  if (s === onAir) {
    ctx.beginPath();
    ctx.arc(x, y, size / 2 + 3, 0, 7);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = hue(s, 0.7, 0.2);
    ctx.stroke();
  }
  if (pic) ctx.drawImage(pic, x - big / 2, y - big / 2, big, big);
}
function tag(words, x, y, size) {
  ctx.font = `400 ${size}px "Bagel Fat One", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(words).width + 10;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.7, w, size * 1.4, 6);
  ctx.fillStyle = '#fff8e6';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillText(words, x, y + 0.5);
  ctx.textAlign = 'left';
}
/** Everyone whose signal is near enough: up from the ground, larger the nearer you are. */
function risen(cam, at, only = () => true) {
  const list = [];
  for (const s of stations) {
    const t = 1 - far(s) / (s.reach * FEEL.wake);
    if (t <= 0 || !only(s)) continue;
    const up = ease(clamp(t * 4, 0, 1));
    const size = (30 + 56 * t) * up;
    const dot = { x: (s.x - cam.x) * cam.z + at.x, y: (s.y - cam.y) * cam.z + at.y };
    list.push({ s, dot, x: dot.x, y: dot.y - (size * 0.5 + 12) * up, size, sing: far(s) <= s.reach, tag: up });
  }
  return list;
}
function drawCar(x, y, turn, { size = 1, lift = 0, speed = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.save();
  ctx.translate(2 + lift * 0.2, 3 + lift);
  ctx.rotate(turn);
  ctx.fillStyle = 'rgba(42,26,46,.28)';
  ctx.beginPath();
  ctx.roundRect(-19, -11, 38, 22, 8);
  ctx.fill();
  ctx.restore();
  ctx.rotate(turn);
  // Its lights reach further the faster it goes.
  const beam = 26 + speed * 46;
  const glow = ctx.createLinearGradient(18, 0, 18 + beam, 0);
  glow.addColorStop(0, 'rgba(255,248,230,.95)');
  glow.addColorStop(1, 'rgba(255,248,230,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(17, -8);
  ctx.lineTo(18 + beam, -8 - beam * 0.32);
  ctx.lineTo(18 + beam, 8 + beam * 0.32);
  ctx.lineTo(17, 8);
  ctx.fill();
  ctx.fillStyle = INK;
  for (const [wx, wy] of [[-12, -13], [6, -13], [-12, 8], [6, 8]]) ctx.fillRect(wx, wy, 8, 5);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#fff8e6';
  ctx.beginPath();
  ctx.roundRect(-19, -10.5, 38, 21, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(3, -7.5, 6, 15, 2.5);
  ctx.roundRect(-13, -7, 4, 14, 2);
  ctx.fill();
  ctx.restore();
}
/** Whoever is next, looking in from the edge of the screen: the empty places always have somewhere to go. */
function peek(at, box) {
  const shown = [];
  for (const s of [...stations].sort((a, b) => far(a) - far(b))) {
    const d = far(s);
    if (d > 1300 || shown.length === 3) break;
    if (d < s.reach * FEEL.wake) continue;
    const [ux, uy] = [(s.x - car.x) / d, (s.y - car.y) / d];
    const px = at.x + ux * d * nearZ();
    const py = at.y + uy * d * nearZ();
    if (px > box.x0 && px < box.x1 && py > box.y0 && py < box.y1) continue;
    const turn = Math.atan2(uy, ux);
    if (shown.some((o) => Math.abs(Math.atan2(Math.sin(o - turn), Math.cos(o - turn))) < 0.42)) continue;
    shown.push(turn);
    const reach = Math.min(ux > 0 ? (box.x1 - at.x) / ux : ux < 0 ? (box.x0 - at.x) / ux : 1e9, uy > 0 ? (box.y1 - at.y) / uy : uy < 0 ? (box.y0 - at.y) / uy : 1e9);
    const size = clamp(62 - d / 22, 34, 58);
    let [x, y] = [at.x + ux * reach, at.y + uy * reach];
    // Not behind the small map: under it, at the edge.
    if (way !== 'dive' && shown.under && x > LITTLE.x - size && y < LITTLE.y + LITTLE.h + size / 2 + 6) continue;
    if (way !== 'dive' && x > LITTLE.x - size && y < LITTLE.y + LITTLE.h + size / 2 + 6) { [x, y] = [wide, LITTLE.y + LITTLE.h + size / 2 + 8]; shown.under = true; }
    drawFace(s, x, y, size, false);
    const words = `${s.short} ${Math.round(d / MILE)} mi`;
    ctx.font = '400 13px "Bagel Fat One", sans-serif';
    const w = ctx.measureText(words).width / 2 + 8;
    // The words stand inside the edge, clear of the face.
    tag(words, clamp(x - ux * (size / 2 + w), w + 3, wide - w - 3), clamp(y - uy * (size / 2 + 13), 14, high - 14), 13);
  }
}
function drawLittle() {
  if (!little) {
    little = document.createElement('canvas');
    little.width = LITTLE.w * dpr;
    little.height = LITTLE.h * dpr;
    land.draw(little.getContext('2d'), { x: COUNTRY.x, y: COUNTRY.y, z: (LITTLE.w - 8) / COUNTRY.wide }, LITTLE.w, LITTLE.h, dpr, { under: pools, plain: true });
  }
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(LITTLE.x, LITTLE.y, LITTLE.w, LITTLE.h, 10);
  ctx.save();
  ctx.clip();
  ctx.drawImage(little, LITTLE.x, LITTLE.y, LITTLE.w, LITTLE.h);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const z = (LITTLE.w - 8) / COUNTRY.wide;
  drawCar(LITTLE.x + LITTLE.w / 2 + (car.x - COUNTRY.x) * z, LITTLE.y + LITTLE.h / 2 + (car.y - COUNTRY.y) * z, car.turn, { size: 0.42 });
  ctx.restore();
}

function draw(now) {
  const cam = camera();
  const at = mid();
  const near = depth === 1 ? 1 : clamp((depth - 0.55) / 0.45, 0, 1);
  land.draw(ctx, cam, wide, high, dpr, { cx: at.x, cy: at.y, under: pools, less: FEEL.light && glide !== null });
  inPixels();
  const on = { x: (car.x - cam.x) * cam.z + at.x, y: (car.y - cam.y) * cam.z + at.y };
  let lift = 0;
  if (hop) {
    const t = ease(clamp((now - hop.at) / FEEL.hop, 0, 1));
    const was = { x: (hop.x - cam.x) * cam.z + at.x, y: (hop.y - cam.y) * cam.z + at.y };
    lift = Math.sin(t * Math.PI) * 22;
    on.x = was.x + (on.x - was.x) * t;
    on.y = was.y + (on.y - was.y) * t - lift;
    if (now - hop.at >= FEEL.hop) hop = null;
  }
  // Between the stalks and the faces: nothing pokes through the car, and its lights never wash over a name.
  const mine = way === 'lens' ? null : () => { const a = ctx.globalAlpha; ctx.globalAlpha = 1; drawCar(on.x, on.y, car.turn, { size: 0.8 + 0.2 * near, lift, speed: car.speed }); ctx.globalAlpha = a; };
  const body = { x: on.x, y: on.y, size: 40, fixed: true };
  if (near < 1) {
    // Far off: everyone at home, small, over the dot of their city.
    ctx.globalAlpha = 1 - near;
    faces(stations.map((s) => {
      const dot = { x: (s.x - cam.x) * cam.z + at.x, y: (s.y - cam.y) * cam.z + at.y };
      return { s, dot, x: dot.x, y: dot.y - 17, size: s === main ? 32 : 26, sing: s === main };
    }).filter((f) => f.dot.x > -20 && f.dot.x < wide + 20 && f.dot.y > -20 && f.dot.y < high + 40), [body], near ? null : mine);
    ctx.globalAlpha = 1;
  }
  if (near > 0) {
    ctx.globalAlpha = near;
    faces(risen(cam, at), [body], mine);
    if (near === 1) peek(at, { x0: 0, x1: wide, y0: 16, y1: high - 16 });
    ctx.globalAlpha = 1;
  }
  if ((way === 'close' || way === 'road') && near === 1) drawLittle();
  if (way === 'lens') drawLens(on);
}
/**
 * A picture only (page.html#dial): the road from Chapel Hill to New York pulled straight, as the scale of a radio. Miles are
 * measured along the road; a station's band is the stretch of road inside its reach.
 */
let trip = null;
function drawDial() {
  if (!trip) {
    const l = roads().route(HOME, NEW_YORK);
    const run = [0];
    for (let i = 2; i < l.length; i += 2) run.push(run.at(-1) + Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / MILE);
    const by = (o) => { let best = { d: 1e9 }; for (let i = 0; i < run.length; i++) { const d = Math.hypot(l[2 * i] - o.x, l[2 * i + 1] - o.y); if (d < best.d) best = { d, m: run[i] }; } return best; };
    trip = { long: run.at(-1), on: [], towns: land.towns.map((t) => ({ ...t, ...by(t) })).filter((t) => t.d < 26 && t.k > 250) };
    for (const s of stations) {
      const inside = run.filter((_, i) => Math.hypot(l[2 * i] - s.x, l[2 * i + 1] - s.y) <= s.reach);
      if (inside.length) trip.on.push({ s, m: by(s).m, from: inside[0], to: inside.at(-1) });
    }
  }
  const here = Number(location.hash.split('=')[1]) || trip.on.find((o) => o.s.short === 'WXPN').m - 12;
  inPixels();
  ctx.fillStyle = '#efe2c4';
  ctx.fillRect(0, 0, wide, high);
  const [left, right, top, foot] = [12, wide - 12, 70, 400];
  const z = (right - left) / FEEL.across;
  const px = (m) => wide / 2 + (m - here) * z;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, right - left, foot - top, 16);
  ctx.fillStyle = '#f7f0df';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const road = foot - 92;
  for (const o of [...trip.on].sort((a, b) => b.to - b.from - (a.to - a.from))) {
    ctx.fillStyle = hue(o.s, 0.82, 0.14, 0.45);
    ctx.fillRect(px(o.from), top, (o.to - o.from) * z, road - top);
  }
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let m = Math.max(0, Math.floor((here - 70) / 5) * 5); m <= Math.min(trip.long, here + 70); m += 5) {
    const long = m % 25 === 0;
    ctx.fillRect(px(m) - 1, road - (long ? 26 : 13), 2, long ? 26 : 13);
    if (long) { ctx.font = '400 17px VT323'; ctx.fillText(m, px(m), road - 36); }
  }
  ctx.fillRect(px(0), road - 6, trip.long * z, 13);
  ctx.fillStyle = '#fff8e6';
  ctx.fillRect(px(0), road - 1.5, trip.long * z, 4);
  ctx.textAlign = 'left';
  let row = 0;
  for (const t of trip.towns.sort((a, b) => a.m - b.m)) {
    if (Math.abs(t.m - here) > 58) continue;
    ctx.fillStyle = INK;
    ctx.fillRect(px(t.m) - 3, road - 3, 6, 7);
    ctx.fillRect(px(t.m) - 1, road + 6, 2, 12 + row * 20);
    ctx.font = '400 17px VT323';
    ctx.fillText(t.name, px(t.m) + 5, road + 22 + row * 20);
    row = (row + 1) % 3;
  }
  ctx.fillStyle = INK;
  ctx.fillRect(wide / 2 - 1.5, top, 3, road - top);
  const list = trip.on.map((o) => { const t = clamp(1 - Math.abs(o.m - here) / 90, 0, 1); return { s: o.s, x: px(o.m), y: top + 96, size: 34 + 56 * t * t, tag: 1, dot: { x: px(o.m), y: road - 6 }, sing: here >= o.from && here <= o.to }; }).filter((f) => f.x > -20 && f.x < wide + 20);
  faces(list, []);
  drawCar(wide / 2, road, 0, { speed: 0.5 });
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(left, top, right - left, foot - top, 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
  // The whole road under it, end to end.
  const y = foot + 96;
  const all = (m) => left + 14 + (m / trip.long) * (right - left - 28);
  for (const o of trip.on) {
    ctx.fillStyle = hue(o.s, 0.78, 0.15, 0.7);
    ctx.fillRect(all(o.from), y - 22, Math.max(3, all(o.to) - all(o.from)), 22);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(all(0), y, all(trip.long) - all(0), 4);
  ctx.font = '400 19px VT323';
  ctx.textBaseline = 'middle';
  ctx.fillText('Chapel Hill', left + 6, y + 20);
  ctx.textAlign = 'right';
  ctx.fillText(`New York, mile ${Math.round(trip.long)}`, right - 6, y + 20);
  ctx.textAlign = 'left';
  drawCar(all(here), y - 34, 0, { size: 0.6 });
}
/** The round glass over the finger: the true roads round the car, as close as the other ways show them. */
function drawLens(on) {
  if (!lens) { drawCar(on.x, on.y, car.turn, { size: 0.8 }); return; }
  const r = FEEL.lens * lens;
  // Over the finger, or under it near the top, so that the hand never hides it.
  const over = on.y - FEEL.lens - 46 > FEEL.lens * 0.15 ? -1 : 1;
  const to = { x: clamp(on.x, FEEL.lens + 6, wide - FEEL.lens - 6), y: on.y + over * (FEEL.lens + 46) };
  const c = { x: on.x + (to.x - on.x) * lens, y: on.y + (to.y - on.y) * lens };
  ctx.beginPath();
  ctx.moveTo(on.x, on.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(on.x, on.y, 7, 0, 7);
  ctx.fillStyle = '#fff8e6';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  const z = (2 * FEEL.lens) / (FEEL.across * MILE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, 7);
  ctx.clip();
  land.draw(ctx, { x: car.x, y: car.y, z }, wide, high, dpr, { cx: c.x, cy: c.y, under: pools, smallTowns: 0 });
  inPixels();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, 7);
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const mine = () => drawCar(c.x, c.y, car.turn, { size: 0.9 * lens, speed: car.speed });
  if (lens <= 0.6) mine();
  else {
    const inside = (s) => Math.hypot(s.x - car.x, s.y - car.y) * z < FEEL.lens;
    faces(risen({ x: car.x, y: car.y, z }, c, inside), [{ x: c.x, y: c.y, size: 40, fixed: true }], mine);
  }
}

// ---- driving
function steer(dt) {
  // Lead: the car goes the way the finger leans, faster the further it leans.
  let [tx, ty] = [0, 0];
  if (finger?.kind === 'lead' && !finger.landing) {
    const [dx, dy] = [finger.x - finger.ox, finger.y - finger.oy];
    const d = Math.hypot(dx, dy);
    const v = FEEL.top * clamp((d - FEEL.rest) / FEEL.lean, 0, 1) ** 1.25;
    if (v) [tx, ty] = [(dx / d) * v, (dy / d) * v];
    // The place it is measured from comes along, so that turning back is quick.
    const most = FEEL.rest + FEEL.lean;
    if (d > most) { finger.ox = finger.x - (dx / d) * most; finger.oy = finger.y - (dy / d) * most; }
  } else if (finger?.kind === 'key') [tx, ty] = [finger.dx * FEEL.top * 0.6, finger.dy * FEEL.top * 0.6];
  else if (finger?.kind === 'pull') return;
  const slow = Math.exp(-dt / (finger ? FEEL.weight : lead ? FEEL.brake : FEEL.glideOn));
  if (still && !finger) car.vx = car.vy = 0;
  car.vx = tx + (car.vx - tx) * slow;
  car.vy = ty + (car.vy - ty) * slow;
  const v = Math.hypot(car.vx, car.vy);
  car.speed = v / FEEL.top;
  if (v < 2) { car.vx = car.vy = car.speed = 0; return; }
  const km = (v * dt) / nearZ();
  if (way === 'road') follow(car.vx / v, car.vy / v, km);
  else {
    if (!drive((car.vx / v) * km, (car.vy / v) * km)) car.speed = 0;
    face(car.vx, car.vy, dt);
  }
  dirty = true;
}
function face(vx, vy, dt) {
  const to = Math.atan2(vy, vx);
  const off = Math.atan2(Math.sin(to - car.turn), Math.cos(to - car.turn));
  car.turn += off * (1 - Math.exp(-dt / 0.07));
}
/** On roads: the finger says which way, the net says which road. */
function follow(ux, uy, km) {
  if (!track) onRoad();
  if (!roads().go(track, ux, uy, km)) { car.vx = car.vy = car.speed = 0; return; }
  const p = roads().at(track.e, track.s);
  const [dx, dy] = [p.x - car.x, p.y - car.y];
  car.x = p.x;
  car.y = p.y;
  if (Math.hypot(dx, dy) > 0.05) face(dx, dy, 0.05); else car.speed = 0;
}

let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (glide) {
    const t = clamp((now - glide.at) / glide.ms, 0, 1);
    depth = glide.from + (glide.to - glide.from) * ease(t);
    if (t === 1) glide = null;
    dirty = true;
  }
  if (hop) dirty = true;
  if (finger?.landing && !hop && depth > 0.9) { finger.landing = false; finger.ox = finger.x - clamp(finger.x - finger.ox, -30, 30); finger.oy = finger.y - clamp(finger.y - finger.oy, -30, 30); }
  steer(dt);
  if (way === 'lens') {
    const to = finger || now < quietSince ? 1 : 0;
    if (lens !== to) { lens = still ? to : clamp(lens + (to ? dt / 0.14 : -dt / 0.22), 0, 1); dirty = true; }
  } else if (way === 'dive') {
    if (finger || car.speed) quietSince = now;
    else if (depth === 1 && !glide && now - quietSince > FEEL.linger) goDepth(0, FEEL.rise);
  }
  if (location.hash.startsWith('#dial')) { if (dirty) { dirty = false; drawDial(); } }
  else if (dirty) { dirty = false; tellKeys(); draw(now); }
  requestAnimationFrame(frame);
}

// ---- the finger
const place = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
/** A touch on a face or on the car means that place, not the few miles beside it. */
function meant(p) {
  const cam = camera();
  const on = (o) => Math.hypot((o.x - cam.x) * cam.z + mid().x - p.x, (o.y - cam.y) * cam.z + mid().y - p.y);
  if (on(car) < 26) return null;
  const s = [...stations].sort((a, b) => on(a) - on(b))[0];
  return on(s) < 16 ? { x: s.x + 5, y: s.y + 8 } : toLand(p.x, p.y);
}
canvas.addEventListener('pointerdown', (e) => {
  if (finger || e.button) return;
  const p = place(e);
  canvas.setPointerCapture(e.pointerId);
  if ((way === 'close' || way === 'road') && p.x > LITTLE.x - 4 && p.y < LITTLE.y + LITTLE.h + 6) {
    const z = (LITTLE.w - 8) / COUNTRY.wide;
    finger = { id: e.pointerId, kind: 'little' };
    putCar(COUNTRY.x + (p.x - LITTLE.x - LITTLE.w / 2) / z, COUNTRY.y + (p.y - LITTLE.y - LITTLE.h / 2) / z);
    hop = null;
    if (!still) { depth = 0.5; goDepth(1, FEEL.dive * 1.6); }
    return;
  }
  finger = { id: e.pointerId, kind: way === 'lens' ? 'lens' : lead ? 'lead' : 'pull', ...p, ox: p.x, oy: p.y, at: e.timeStamp };
  if (way === 'lens') toFinger(p);
  if (way === 'dive') {
    if (depth < 0.5) {
      const to = meant(p);
      if (to) putCar(to.x, to.y);
      finger.landing = true;
    }
    goDepth(1, FEEL.dive);
  }
  if (finger.kind === 'pull') car.vx = car.vy = 0;
  dirty = true;
});
function toFinger(p) {
  const to = toLand(p.x, p.y);
  const [dx, dy] = [to.x - car.x, to.y - car.y];
  car.x = clamp(to.x, 0, COUNTRY.wide);
  car.y = clamp(to.y, 0, COUNTRY.high);
  if (Math.hypot(dx, dy) > 4) face(dx, dy, 0.05);
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== finger?.id) return;
  const p = place(e);
  if (finger.kind === 'pull') {
    const z = nearZ();
    const [dx, dy] = [p.x - finger.x, p.y - finger.y];
    const dt = Math.max(1, e.timeStamp - finger.at) / 1000;
    if (way === 'road') follow(-dx / (Math.hypot(dx, dy) || 1), -dy / (Math.hypot(dx, dy) || 1), Math.hypot(dx, dy) / z);
    else drive(-dx / z, -dy / z);
    car.vx = car.vx * 0.6 - (dx / dt) * 0.4;
    car.vy = car.vy * 0.6 - (dy / dt) * 0.4;
    if (Math.hypot(dx, dy) > 1 && way !== 'road') face(-dx, -dy, dt);
  } else if (finger.kind === 'lens') toFinger(p);
  Object.assign(finger, p, { at: e.timeStamp });
  dirty = true;
});
function letGo(e) {
  if (e.pointerId !== finger?.id) return;
  if (finger.kind === 'pull' && (still || e.timeStamp - finger.at > 80)) car.vx = car.vy = 0;
  if (way === 'lens') quietSince = performance.now() + 1100;
  else quietSince = performance.now();
  finger = null;
  dirty = true;
}
canvas.addEventListener('pointerup', letGo);
canvas.addEventListener('pointercancel', letGo);
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
canvas.addEventListener('keydown', (e) => {
  const a = ARROWS[e.key];
  if (!a || (finger && finger.kind !== 'key')) return;
  e.preventDefault();
  if (way === 'lens') { car.x = clamp(car.x + a[0] * 12, 0, COUNTRY.wide); car.y = clamp(car.y + a[1] * 12, 0, COUNTRY.high); quietSince = performance.now() + 1100; dirty = true; return; }
  finger = { kind: 'key', key: e.key, dx: a[0], dy: a[1] };
  if (way === 'dive') goDepth(1, FEEL.dive);
});
canvas.addEventListener('keyup', (e) => { if (finger?.key === e.key) finger = null; });

// ---- the drawing's own controls
function choose(to) {
  way = to;
  finger = null;
  car.vx = car.vy = car.speed = 0;
  lead = WAYS[to].lead ?? true;
  lens = 0;
  track = null;
  for (const b of document.querySelectorAll('[data-way]')) b.setAttribute('aria-pressed', b.dataset.way === to);
  el('note').textContent = WAYS[to].note;
  tellGrip();
  if (to === 'road') onRoad();
  goDepth(to === 'close' || to === 'road' ? 1 : 0, FEEL.dive * 1.6);
  dirty = true;
}
function tellGrip() {
  el('grip').hidden = way === 'lens';
  el('grip').textContent = lead ? 'Finger leads the car' : 'Finger pulls the land';
}
for (const b of document.querySelectorAll('[data-way]')) b.onclick = () => choose(b.dataset.way);
el('grip').onclick = () => { lead = !lead; tellGrip(); };

function size() {
  const r = el('stage').getBoundingClientRect();
  wide = r.width;
  high = r.height;
  LITTLE.x = wide - LITTLE.w - 10;
  dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(wide * dpr);
  canvas.height = Math.round(high * dpr);
  little = null;
  dirty = true;
}
if (location.hash.startsWith('#dial')) el('sketch').hidden = el('foot').hidden = true;
new ResizeObserver(size).observe(el('stage'));
size();
tellAir();
choose('dive');
Promise.all([document.fonts.load('400 13px "Bagel Fat One"'), document.fonts.load('400 17px VT323'), ...stations.flatMap((s) => [picture(s, 'rest'), picture(s, 'sing')])]).then(() => { little = null; dirty = true; window.ready = true; });
requestAnimationFrame(frame);
