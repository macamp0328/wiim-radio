// Draws the packed land (pack.py) on a canvas at any distance. Shared by the smoothness test (smooth.html) and the rough
// version (app.js). A view is { x, y, z }: the place in the middle, in kilometres, and how many pixels one kilometre takes.
// Only stations have colour, so everything here is ink, cream and what lies between.
const INK = '#2a1a2e';
const LAND = '#e3d3b1';
const WATER = '#f6efe0';

function makeLand(PACK) {
  const G = PACK.grid;

  /** The packed decimals as lists of points in kilometres: [x, y, x, y, ...]. */
  function unpack(text) {
    const lines = [];
    let line = [];
    let x = 0;
    let y = 0;
    let n = 0;
    let sign = 1;
    let any = false;
    const put = () => {
      if (!any) return;
      const v = n * sign;
      if (line.length % 2 === 0) x = line.length ? x + v : v;
      else y = line.length > 1 ? y + v : v;
      line.push(line.length % 2 === 0 ? x : y);
      n = 0;
      sign = 1;
      any = false;
    };
    for (let i = 0; i <= text.length; i++) {
      const c = i < text.length ? text.charCodeAt(i) : 10;
      if (c >= 48 && c <= 57) {
        n = n * 10 + c - 48;
        any = true;
      } else {
        put();
        if (c === 45) sign = -1;
        else if (c === 10) {
          for (let k = 0; k < line.length; k++) line[k] *= G;
          if (line.length > 3) lines.push(line);
          line = [];
        }
      }
    }
    return lines;
  }

  /** Fewer points, none further than `tol` km from the line (Douglas and Peucker). */
  function thin(l, tol) {
    const last = l.length / 2 - 1;
    const keep = new Uint8Array(last + 1);
    keep[0] = keep[last] = 1;
    const todo = [[0, last]];
    while (todo.length) {
      const [i, j] = todo.pop();
      const ax = l[2 * i];
      const ay = l[2 * i + 1];
      const dx = l[2 * j] - ax;
      const dy = l[2 * j + 1] - ay;
      const long = dx * dx + dy * dy;
      let far = tol * tol;
      let k = -1;
      for (let q = i + 1; q < j; q++) {
        const px = l[2 * q] - ax;
        const py = l[2 * q + 1] - ay;
        const t = long ? Math.max(0, Math.min(1, (px * dx + py * dy) / long)) : 0;
        const ex = px - t * dx;
        const ey = py - t * dy;
        const d = ex * ex + ey * ey;
        if (d > far) {
          far = d;
          k = q;
        }
      }
      if (k > 0) {
        keep[k] = 1;
        todo.push([i, k], [k, j]);
      }
    }
    const out = [];
    for (let i = 0; i <= last; i++) if (keep[i]) out.push(l[2 * i], l[2 * i + 1]);
    return out;
  }

  const TILE = 160; // km
  /** Lines cut into squares, each one path, so that only what is on the screen is drawn. */
  function tilesOf(lines) {
    const tiles = new Map();
    for (const l of lines) {
      let was = null;
      for (let i = 0; i + 3 < l.length; i += 2) {
        const [ax, ay, bx, by] = [l[i], l[i + 1], l[i + 2], l[i + 3]];
        const key = `${Math.floor((ax + bx) / 2 / TILE)},${Math.floor((ay + by) / 2 / TILE)}`;
        let t = tiles.get(key);
        if (!t) tiles.set(key, (t = { path: new Path2D(), x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }));
        if (key !== was) t.path.moveTo(ax, ay);
        t.path.lineTo(bx, by);
        t.x0 = Math.min(t.x0, ax, bx);
        t.x1 = Math.max(t.x1, ax, bx);
        t.y0 = Math.min(t.y0, ay, by);
        t.y1 = Math.max(t.y1, ay, by);
        was = key;
      }
    }
    return [...tiles.values()];
  }

  /** Filled shapes cut into the same squares (Sutherland and Hodgman), a hair larger so that no seam shows. */
  function fillsOf(rings, tile = TILE) {
    const tiles = new Map();
    const cut = (l, axis, at, sign) => {
      const out = [];
      const n = l.length;
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n;
        const a = (l[i + axis] - at) * sign;
        const b = (l[j + axis] - at) * sign;
        if (a >= 0) out.push(l[i], l[i + 1]);
        if (a >= 0 !== b >= 0) {
          const t = a / (a - b);
          out.push(l[i] + (l[j] - l[i]) * t, l[i + 1] + (l[j + 1] - l[i + 1]) * t);
        }
      }
      return out;
    };
    const HAIR = 0.4;
    for (const r of rings) {
      let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < r.length; i += 2) {
        x0 = Math.min(x0, r[i]);
        x1 = Math.max(x1, r[i]);
        y0 = Math.min(y0, r[i + 1]);
        y1 = Math.max(y1, r[i + 1]);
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
            t = { path: new Path2D(), x0: i * tile - 1, y0: j * tile - 1, x1: (i + 1) * tile + 1, y1: (j + 1) * tile + 1 };
            tiles.set(key, t);
          }
          t.path.moveTo(p[0], p[1]);
          for (let k = 2; k < p.length; k += 2) t.path.lineTo(p[k], p[k + 1]);
          t.path.closePath();
        }
      }
    }
    return [...tiles.values()];
  }

  const raw = {};
  for (const k of ['interstate', 'federal', 'state', 'borders', 'coast', 'rivers', 'lakes']) raw[k] = unpack(PACK[k]);
  const size = (l) => Math.hypot(l[0] - l[l.length - 2], l[1] - l[l.length - 1]);
  const at = (names, tol, least = 0) => {
    const o = {};
    for (const k of names) o[k] = raw[k].map((l) => (tol ? thin(l, tol) : l)).filter((l) => !least || size(l) > least || k === 'coast');
    return o;
  };
  // Three distances: close up, on the way, and the whole country. Each has only what can be seen from there.
  const LEVELS = [
    { from: 1.1, ...at(Object.keys(raw), 0) },
    { from: 0.35, ...at(['interstate', 'federal', 'borders', 'coast', 'rivers', 'lakes'], 1.2) },
    { from: 0, ...at(['interstate', 'borders', 'coast', 'lakes'], 4) },
  ].map((l) => ({
    from: l.from,
    land: fillsOf(l.coast, l.from ? TILE : 9999),
    shore: tilesOf(l.coast),
    lakes: fillsOf(l.lakes, l.from ? TILE : 9999),
    rivers: tilesOf(l.rivers ?? []),
    borders: tilesOf(l.borders),
    interstate: tilesOf(l.interstate),
    federal: tilesOf(l.federal ?? []),
    state: tilesOf(l.state ?? []),
  }));

  const towns = PACK.towns.map(([name, x, y, k]) => ({ name, x: x * G, y: y * G, k }));

  /**
   * One frame. `less` leaves out the small roads and the pale middle of the interstates (the first fallback).
   * `dpr` is how many real pixels one of the page's takes. (cx, cy) is where on the screen the view's middle lies. `under`
   * draws on the land and under the roads: the stations' pools. `plain` stops there.
   */
  function draw(ctx, view, wide, high, dpr, { less = false, names = true, cx = wide / 2, cy = high / 2, under = null, smallTowns = 1.3, plain = false } = {}) {
    const { x, y, z } = view;
    const level = LEVELS.find((l) => z >= l.from);
    const see = { x0: x - (cx + 3) / z, x1: x + (wide - cx + 3) / z, y0: y - (cy + 3) / z, y1: y + (high - cy + 3) / z };
    const seen = (t) => t.x1 >= see.x0 && t.x0 <= see.x1 && t.y1 >= see.y0 && t.y0 <= see.y1;
    const inPixels = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inPixels();
    ctx.fillStyle = WATER;
    ctx.fillRect(0, 0, wide, high);
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (cx - x * z) * dpr, (cy - y * z) * dpr);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const fill = (tiles, colour) => {
      ctx.fillStyle = colour;
      for (const t of tiles) if (seen(t)) ctx.fill(t.path);
    };
    const line = (tiles, colour, px, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = colour;
      ctx.lineWidth = px / z;
      for (const t of tiles) if (seen(t)) ctx.stroke(t.path);
      ctx.globalAlpha = 1;
    };
    // Lines grow as you come down to them, from a thread to a road.
    const near = Math.max(0, Math.min(1, (z - 0.1) / 1.9));
    fill(level.land, LAND);
    line(level.rivers, WATER, 1 + near);
    fill(level.lakes, WATER);
    under?.(ctx, z);
    line(level.borders, INK, 0.7 + near * 0.7, 0.3);
    line(level.shore, INK, 1 + near * 0.6, 0.75);
    if (plain) return;
    if (!less) line(level.state, INK, 0.8, 0.3);
    line(level.federal, INK, 0.5 + near * 0.8, 0.25 + near * 0.3);
    line(level.interstate, INK, 0.7 + near * 3.1, 0.35 + near * 0.65);
    if (!less && near > 0.35) line(level.interstate, '#fff8e6', near * 1.3);
    inPixels();
    if (names && z > 0.7) {
      ctx.font = '400 17px VT323, monospace';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const taken = []; // the larger town keeps its name where two would run together
      for (const t of towns) {
        const px = (t.x - x) * z + cx;
        const py = (t.y - y) * z + cy;
        if (px < -90 || px > wide + 9 || py < -9 || py > high + 9) continue;
        if (t.k < 500 && z < smallTowns) continue;
        ctx.fillStyle = INK;
        ctx.strokeStyle = LAND;
        ctx.lineWidth = 3;
        ctx.fillRect(px - 3, py - 3, 6, 6);
        const end = px + 9 + t.name.length * 7;
        if (taken.some((o) => px < o.end && end > o.px && Math.abs(py - o.py) < 13)) continue;
        taken.push({ px, py, end });
        ctx.strokeText(t.name, px + 7, py - 1);
        ctx.fillText(t.name, px + 7, py - 1);
      }
    }
  }

  return { draw, raw, towns, thin };
}
