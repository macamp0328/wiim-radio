// The roads as a net to drive along: every line is an edge, and lines that end on the same spot meet there.
function makeRoads(raw) {
  const COST = { interstate: 1, federal: 1.35, state: 1.6 };
  const edges = [];
  const nodes = new Map();
  const name = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
  for (const kind of ['interstate', 'federal', 'state']) {
    for (const l of raw[kind]) {
      const run = [0];
      for (let i = 2; i < l.length; i += 2) run.push(run.at(-1) + Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]));
      const e = { i: edges.length, l, run, long: run.at(-1), cost: COST[kind], a: name(l[0], l[1]), b: name(l.at(-2), l.at(-1)) };
      edges.push(e);
      for (const n of [e.a, e.b]) {
        if (!nodes.has(n)) nodes.set(n, []);
        nodes.get(n).push(e);
      }
    }
  }
  const spot = (n) => n.split(',').map(Number);

  // Which roads pass through each square of 20 km, to find the nearest one fast.
  const CELL = 20;
  const cells = new Map();
  for (const e of edges) {
    for (let i = 0; i < e.run.length; i++) {
      const key = `${Math.floor(e.l[2 * i] / CELL)},${Math.floor(e.l[2 * i + 1] / CELL)}`;
      if (!cells.has(key)) cells.set(key, new Set());
      cells.get(key).add(e);
    }
  }

  // The largest joined piece: nobody is put down on a road that leads nowhere.
  const joined = new Set();
  {
    const seen = new Set();
    let most = 0;
    for (const start of nodes.keys()) {
      if (seen.has(start)) continue;
      const piece = new Set();
      const todo = [start];
      seen.add(start);
      while (todo.length) {
        const n = todo.pop();
        for (const e of nodes.get(n)) {
          piece.add(e);
          for (const m of [e.a, e.b]) if (!seen.has(m)) { seen.add(m); todo.push(m); }
        }
      }
      if (piece.size > most) { most = piece.size; joined.clear(); for (const e of piece) joined.add(e); }
    }
  }

  /** The nearest place on a road: which road, and how far along it. */
  function nearest(x, y) {
    let best = null;
    const ci = Math.floor(x / CELL);
    const cj = Math.floor(y / CELL);
    for (let ring = 0; ring < 90 && (!best || (ring - 1) * CELL < best.d); ring++) {
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        for (const e of cells.get(`${ci + i},${cj + j}`) ?? []) {
          if (!joined.has(e)) continue;
          for (let k = 0; k + 1 < e.run.length; k++) {
            const [ax, ay, bx, by] = [e.l[2 * k], e.l[2 * k + 1], e.l[2 * k + 2], e.l[2 * k + 3]];
            const dx = bx - ax;
            const dy = by - ay;
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
            const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
            if (!best || d < best.d) best = { d, e, s: e.run[k] + t * Math.hypot(dx, dy) };
          }
        }
      }
    }
    return best && { e: best.e, s: best.s };
  }

  /** The place `s` km along a road, and which way it runs there. */
  function at(e, s) {
    let k = 0;
    while (k + 2 < e.run.length && e.run[k + 1] < s) k++;
    const long = e.run[k + 1] - e.run[k] || 1;
    const t = Math.max(0, Math.min(1, (s - e.run[k]) / long));
    const dx = e.l[2 * k + 2] - e.l[2 * k];
    const dy = e.l[2 * k + 3] - e.l[2 * k + 1];
    return { x: e.l[2 * k] + dx * t, y: e.l[2 * k + 1] + dy * t, ux: dx / long, uy: dy / long };
  }

  /** Shortest ways out from a set of starts [node, cost, first step], over the net. `visit` returns true to stop. */
  function search(starts, visit) {
    const best = new Map();
    const heap = [];
    const push = (v) => {
      let i = heap.push(v) - 1;
      while (i && heap[(i - 1) >> 1].c > heap[i].c) { const p = (i - 1) >> 1; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0];
      const end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        for (let i = 0; ;) {
          let m = i;
          for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c].c < heap[m].c) m = c;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    for (const [n, c, step] of starts) push({ n, c, step, from: null });
    while (heap.length) {
      const here = pop();
      if (best.has(here.n)) continue;
      best.set(here.n, here);
      if (visit(here)) return;
      for (const e of nodes.get(here.n) ?? []) {
        const n = e.a === here.n ? e.b : e.a;
        if (!best.has(n)) push({ n, c: here.c + e.long * e.cost, step: { e, dir: e.a === here.n ? 1 : -1 }, from: here });
      }
    }
  }
  const back = (end) => {
    const steps = [];
    for (let v = end; v; v = v.from) steps.unshift(v.step);
    return steps;
  };
  const starts = (e, s) => [
    [e.b, (e.long - s) * e.cost, { e, dir: 1 }],
    [e.a, s * e.cost, { e, dir: -1 }],
  ];

  /**
   * The road that best goes the finger's way (ux, uy) from a place on the net: as far that way as it can within `reach` km of
   * driving, for the least of it. Turning back (`dir` is the way it runs now) costs extra, or it would dither. Null when
   * nothing gets at least `least` km further.
   */
  function plan(e, s, ux, uy, dir = 0, reach = 150, least = 1.5, aside = 0.3) {
    const here = at(e, s);
    let best = null;
    let most = -1e9;
    search(starts(e, s).map(([n, c, step]) => [n, c + (dir && step.dir !== dir ? 12 : 0), step]), (v) => {
      if (v.c > reach) return true;
      const [x, y] = spot(v.n);
      const gain = (x - here.x) * ux + (y - here.y) * uy;
      const score = gain - aside * Math.abs((x - here.x) * uy - (y - here.y) * ux) - 0.2 * v.c;
      if (gain > least && score > most) { most = score; best = v; }
      return false;
    });
    if (best) return back(best);
    // A long road with no crossing in reach: go along it, if it goes that way.
    const along = here.ux * ux + here.uy * uy;
    return starts(e, s).every(([, c]) => c > reach) && Math.abs(along) > 0.35 ? [{ e, dir: along > 0 ? 1 : -1 }] : null;
  }

  /**
   * Drives `km` along the net, the finger's way. `t` is where it is and what it means to do: { e, s, plan, ux, uy, dir, round }.
   * At the water's edge it looks much further and goes round; once it does, it keeps at it while the finger stays about so.
   * False when there is no road that way at all.
   */
  function go(t, ux, uy, km) {
    const turned = t.ux === undefined || t.ux * ux + t.uy * uy < (t.round ? 0.8 : 0.98);
    let wants = turned || !t.plan?.length;
    for (let n = 0; n < 60 && km > 0; n++) {
      if (wants) {
        wants = false;
        [t.ux, t.uy, t.round] = [ux, uy, false];
        t.plan = plan(t.e, t.s, ux, uy, t.dir);
        if (!t.plan) {
          t.plan = plan(t.e, t.s, ux, uy, 0, 520, 40, 0.1);
          t.round = !!t.plan;
        }
        if (!t.plan) return false;
      }
      const { e, dir } = t.plan[0];
      if (e !== t.e) { t.e = e; t.s = dir > 0 ? 0 : e.long; }
      t.dir = dir;
      const room = dir > 0 ? e.long - t.s : t.s;
      if (km < room) { t.s += dir * km; return true; }
      t.s = dir > 0 ? e.long : 0;
      km -= room;
      t.plan.shift();
      wants = !t.plan.length;
    }
    return true;
  }

  /** The whole way from one place to another, as points. */
  function route(from, to) {
    const a = nearest(...from);
    const b = nearest(...to);
    let end = null;
    search(starts(a.e, a.s), (v) => (v.n === b.e.a || v.n === b.e.b ? ((end = v), true) : false));
    const line = [at(a.e, a.s).x, at(a.e, a.s).y];
    back(end).forEach(({ e, dir }, i) => {
      const n = e.run.length;
      for (let k = 0; k < n; k++) {
        const q = dir > 0 ? k : n - 1 - k;
        if (i === 0 && (dir > 0 ? e.run[q] < a.s : e.run[q] > a.s)) continue;
        line.push(e.l[2 * q], e.l[2 * q + 1]);
      }
    });
    return line;
  }

  return { nearest, at, go, route, share: joined.size / edges.length };
}
