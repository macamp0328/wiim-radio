// The drawing's page: four ideas on the same stations. STATIONS, HOURS and COUNTRY are put above by build.mjs.
// It plays nothing: a Play key only says what would be tuned.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const state = { idea: 'a', hour: 0, ends: 'ours', sel: null, playing: null };

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'html') node.innerHTML = v;
    else if (v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const short = (s) => (/^[KW][A-Z]{3} /.test(s.name) ? s.name.split(' ')[0] : s.name.replace(/^The /, '').replace(/^104\.5 /, '').replace(/ 104\.7$/, ''));
const lip = (s) => `oklch(0.68 0.15 ${s.hue})`;
const neon = (s) => `oklch(${s.light} 0.26 ${s.hue})`;

// Where a station is at the hour chosen.
function at(s) {
  const o = HOURS[state.hour].on[s.name];
  return {
    t: o?.t ?? s.t, d: o?.d ?? s.d, room: o?.room ?? s.room,
    talk: o?.talk ?? !!s.talk, show: o?.show ?? null, song: o?.song ?? s.song, away: !!o && !s.talk && !o.talk,
  };
}
const talkers = () => STATIONS.filter((s) => at(s).talk);
const bySlot = (slot) => STATIONS.find((s) => s.slot === slot);

/* ---- Pictures of our own, ink outlines only (no colour: only stations have it) ---------------- */
const ink = 'fill="#fff8e6" stroke="#2a1a2e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const svg = (box, body) => `<svg viewBox="${box}" aria-hidden="true"><g ${ink}>${body}</g></svg>`;
const PIC = {
  tea: svg('0 0 64 54', '<path d="M24 4q-6 6 0 12M36 4q-6 6 0 12" fill="none"/><path d="M12 22h34v10q0 14-17 14T12 32z"/><path d="M46 25q12-2 10 7t-12 8" fill="none"/><path d="M4 50h50" fill="none"/>'),
  boil: svg('0 0 64 54', '<path d="M24 16h24v34H24z"/><path d="M48 23q12-1 11 10t-11 11" fill="none"/><path d="M22 18q-4-10 8-9 4-8 12-2 10-3 8 11z"/><path d="M3 30h14l-3 20H6z"/><path d="M5 38h10" fill="none"/>'),
  tune: svg('0 0 64 54', '<ellipse cx="17" cy="41" rx="9" ry="7"/><ellipse cx="45" cy="36" rx="9" ry="7"/><path d="M26 41V12l28-6v30M26 21l28-6" fill="none"/>'),
  what: svg('0 0 64 54', '<circle cx="30" cy="30" r="21"/><circle cx="30" cy="30" r="5"/><path d="M46 12q0-9 8-9t7 7q0 4-7 7v4" fill="none"/><path d="M54 29v.5" fill="none"/>'),
  classical: svg('0 0 64 54', '<path d="M32 4v46M22 14q10-8 20 0-8 8 0 16 6 16-10 18-16-2-10-18 8-8 0-16z"/>'),
  rock: svg('0 0 64 54', '<path d="M38 8L14 32l8 2-10 16 30-20-9-2 17-20z"/>'),
  radio: svg('0 0 52 42', '<path d="M12 12L40 2" fill="none"/><rect x="4" y="12" width="44" height="27" rx="6"/><circle cx="16" cy="26" r="7"/><path d="M29 21h13M29 27h13M29 33h13" fill="none"/>'),
  crates: svg('0 0 52 42', '<path d="M4 24h22v15H4zM28 24h20v15H28zM15 8h22v15H15z"/><path d="M19 9v-6M25 9V3M31 9V5" fill="none"/>'),
  piano: svg('0 0 52 42', '<path d="M5 8h42v22H5z"/><path d="M5 30h42v6H5zM12 36v4M40 36v4" fill="none"/><path d="M13 8v12M21 8v12M31 8v12M39 8v12" stroke-width="4"/>'),
  bed: svg('0 0 52 42', '<path d="M5 12v27M5 30h42v9M47 30v-7q0-5-8-5H20v12"/><path d="M9 24h9v6H9z"/><path d="M33 3h8l-8 9h8" fill="none"/>'),
  sofa: svg('0 0 52 42', '<path d="M10 22V11q0-4 4-4h24q4 0 4 4v11"/><path d="M4 20q6-3 7 4v3h30v-3q1-7 7-4v16H4zM9 36v4M43 36v4"/>'),
  kettle: svg('0 0 52 42', '<path d="M14 16h24l4 23H10z"/><path d="M18 16q8-12 16 0M38 24l10-7" fill="none"/><path d="M20 4q-3 3 0 6M28 2q-3 3 0 6" fill="none"/>'),
  horn: svg('0 0 52 42', '<path d="M5 17h27q9 0 15-9v24q-6-9-15-9H5z"/><path d="M14 17v-8M21 17v-8M28 17v-8M11 9h6M18 9h6M25 9h6" fill="none"/><path d="M12 23q0 10 9 10h5q8 0 8-10" fill="none"/>'),
  ball: svg('0 0 52 42', '<path d="M26 0v8" fill="none"/><circle cx="26" cy="23" r="15"/><path d="M11 23h30M26 8q-13 15 0 30M26 8q13 15 0 30" fill="none"/><path d="M4 8l5 3M48 10l-5 3M5 36l5-3" fill="none"/>'),
  chair: svg('0 0 52 42', '<path d="M14 6l4 24h18l-2-10"/><path d="M14 30l-6 8M36 30l4 8M6 38q22 8 40-2" fill="none"/>'),
  amp: svg('0 0 52 42', '<rect x="7" y="8" width="38" height="31" rx="3"/><circle cx="26" cy="27" r="9"/><circle cx="26" cy="27" r="2"/><path d="M13 14h5M24 14h5M35 14h5" fill="none"/>'),
};

/* ---- The face of a station, and the card at the foot ------------------------------------------- */
function faceButton(s, onPick, tag = false) {
  const face = el('button', { class: 'face', type: 'button', 'aria-label': s.name, 'data-slot': s.slot, onclick: onPick });
  face.style.setProperty('--neon', neon(s));
  face.innerHTML = s.rest + (tag ? `<span class="tag">${short(s)}</span>` : '');
  face.sings = false;
  return face;
}
// The face picked sings, the one playing glows. A face is only redrawn when that changes.
function dress(face, on) {
  const slot = Number(face.dataset.slot);
  const s = bySlot(slot);
  face.classList.toggle('on', on);
  face.classList.toggle('playing', state.playing === slot);
  face.setAttribute('aria-pressed', String(on));
  const sings = on || state.playing === slot;
  if (sings !== face.sings) {
    face.sings = sings;
    face.firstElementChild.outerHTML = sings ? s.sing : s.rest;
  }
}

let toastTimer;
function toast(words) {
  document.querySelector('.toast')?.remove();
  const note = el('div', { class: 'toast', role: 'status' }, words);
  document.body.append(note);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => note.remove(), 3200);
}

function makeCard() {
  const box = el('div', { class: 'card' });
  let shown = null;
  return {
    el: box,
    show(s, { place, line, empty } = {}) {
      const key = s ? `${s.slot}|${state.hour}|${place}|${line}|${state.playing}` : empty;
      if (key === shown) return;
      shown = key;
      if (!s) {
        box.replaceChildren(el('div', { class: 'what' }, el('div', { class: 'well' }, el('div', {}, empty))));
        return;
      }
      const now = at(s);
      const talk = now.talk;
      const [title, artist] = now.song ?? [];
      // A programme is cream and a song green, as on the station keys: so talk never looks like a song.
      const well = el('div', { class: 'well' },
        now.show ? el('div', { class: 'show' }, now.show) : null,
        talk ? el('div', { class: 'show' }, now.show ? 'talk' : title) : el('div', {}, title),
        talk ? (now.show ? null : el('div', { class: 'artist' }, artist)) : el('div', { class: 'artist' }, artist));
      const note = line ?? (now.away ? 'Moved for this programme' : talk ? 'Talk has no place on the line' : s.talk ? 'Music now, so it joins in' : now.show ? 'On for this hour' : 'Where it usually sits');
      const what = el('div', { class: 'what' },
        el('div', { class: 'who' }, el('b', {}, s.name), el('span', {}, place ?? s.city)),
        well,
        el('div', { class: 'why' }, note));
      const on = state.playing === s.slot;
      const play = el('button', {
        class: 'play', type: 'button', 'aria-pressed': String(on),
        onclick: () => {
          state.playing = s.slot;
          toast(`On the real page this would tune ${s.name}. This drawing plays nothing.`);
          draw();
        },
      }, el('i'), 'Play');
      box.replaceChildren(what, play);
    },
  };
}
const head = (back, title) => el('div', { class: 'head' },
  el('button', { class: 'back', type: 'button', onclick: () => toast('Only a drawing: that key leads nowhere here.') }, `‹ ${back}`),
  el('h1', {}, title));

function glide(from, to, ms, step) {
  if (still.matches) { step(to); return () => {}; }
  const t0 = performance.now();
  let id = requestAnimationFrame(function go(now) {
    const k = clamp((now - t0) / ms, 0, 1);
    step(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) id = requestAnimationFrame(go);
  });
  return () => cancelAnimationFrame(id);
}

/* ==== A: the dial. One question, one line, one face at a time =================================== */
function ideaA() {
  let pos = 8;
  let stop = () => {};
  let talking = null;
  let line = [];
  const card = makeCard();
  const faces = new Map();
  const win = el('div', { class: 'dial-window', tabindex: 0, role: 'listbox', 'aria-label': 'Stations from cup of tea to boilermaker' }, el('div', { class: 'needle' }));
  for (const s of STATIONS) {
    const f = faceButton(s, null, true);
    faces.set(s.slot, f);
    win.append(f);
  }
  const scale = el('div', { class: 'scale', 'aria-hidden': 'true' });
  const talkWho = el('div', { style: 'display:flex;gap:8px' });
  const talk = el('div', { class: 'talkrow' }, el('span', { html: PIC.radio, style: 'width:42px' }), el('span', {}, 'Talking'), talkWho);
  const screen = el('section', { class: 'screen' },
    head('More', 'By feel'),
    win,
    el('div', { class: 'ends' },
      el('div', { class: 'end', html: `${PIC.tea}Cup of tea` }),
      el('div', { class: 'end', html: `${PIC.boil}Boilermaker` })),
    scale, talk, card.el);

  const current = () => (talking !== null ? bySlot(talking) : line[clamp(Math.round(pos), 0, line.length - 1)]);

  function layout() {
    const sel = current();
    for (const s of STATIONS) {
      const f = faces.get(s.slot);
      const i = line.indexOf(s);
      f.hidden = i < 0 && talking !== s.slot;
      if (f.hidden) continue;
      const k = talking === null ? i - pos : talking === s.slot ? 0 : i - pos + (i < pos ? -1.4 : 1.4);
      const far = Math.abs(k);
      const x = Math.sign(k) * (Math.min(far, 1) * 124 + Math.max(0, far - 1) * 62);
      const size = 1 + Math.max(0, 1 - far) * 1.95;
      f.style.transform = `translateX(${x}px) scale(${size})`;
      f.style.zIndex = far < 0.5 ? 3 : 2;
      f.style.boxShadow = '';
      f.querySelector('.tag').hidden = far < 0.5;
      dress(f, sel === s && far < 0.5);
      if (sel === s && far < 0.5) f.style.boxShadow = state.playing === s.slot ? `0 0 0 2px #fff, 0 0 0 4px ${neon(s)}, 0 0 10px 5px ${neon(s)}` : '0 0 0 2px #fff, 0 0 0 3.5px #2a1a2e';
    }
    drawScale(sel);
    card.show(sel);
  }

  function drawScale(sel) {
    const width = scale.clientWidth;
    if (!width) return;
    const x = (t) => 10 + (t / 100) * (width - 20);
    const parts = [el('div', { class: 'rule' })];
    let last = -99;
    let high = 0;
    for (const s of line) {
      const px = x(at(s).t);
      high = px - last < 9 ? high + 1 : 0;
      last = px;
      parts.push(el('div', { class: 'pip', style: `left:${px}px;top:${33 - high * 8}px;background:${lip(s)}` }));
    }
    const now = sel && at(sel);
    if (sel && !now.talk) {
      if (now.away && now.t !== sel.t && !sel.talk) {
        const a = x(sel.t);
        const b = x(now.t);
        parts.push(el('div', { class: 'walk', style: `left:${Math.min(a, b)}px;width:${Math.abs(a - b)}px` }));
        parts.push(el('div', { class: 'home', style: `left:${a}px` }));
      }
      parts.push(el('div', { class: 'pin', style: `left:${x(now.t)}px` }));
    }
    scale.replaceChildren(...parts);
  }

  function go(index) {
    talking = null;
    stop();
    stop = glide(pos, clamp(index, 0, line.length - 1), 380, (v) => { pos = v; layout(); });
  }

  let drag = null;
  win.addEventListener('pointerdown', (e) => {
    stop();
    if (talking !== null) { talking = null; }
    drag = { x: e.clientX, pos, moved: 0, last: e.clientX, v: 0, slot: e.target.closest('.face')?.dataset.slot };
    win.setPointerCapture(e.pointerId);
  });
  win.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x));
    drag.v = e.clientX - drag.last;
    drag.last = e.clientX;
    pos = clamp(drag.pos - (e.clientX - drag.x) / 62, -0.3, line.length - 0.7);
    layout();
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved < 6) {
      const tapped = d.slot ? line.indexOf(bySlot(Number(d.slot))) : -1;
      const middle = win.getBoundingClientRect().left + win.clientWidth / 2;
      go(tapped >= 0 ? tapped : Math.round(pos) + Math.sign(e.clientX - middle));
    } else go(Math.round(pos - clamp(d.v / 10, -4, 4)));
  };
  win.addEventListener('pointerup', end);
  win.addEventListener('pointercancel', end);
  win.addEventListener('click', (e) => {
    const slot = e.detail === 0 && e.target.closest('.face')?.dataset.slot; // a key press, not a finger
    if (slot) go(line.indexOf(bySlot(Number(slot))));
  });
  win.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); go(Math.round(pos) + step); }
  });
  let sliding = false;
  const slide = (e) => {
    const box = scale.getBoundingClientRect();
    const t = clamp((e.clientX - box.left - 10) / (box.width - 20), 0, 1) * 100;
    let best = 0;
    line.forEach((s, i) => { if (Math.abs(at(s).t - t) < Math.abs(at(line[best]).t - t)) best = i; });
    go(best);
  };
  scale.addEventListener('pointerdown', (e) => { sliding = true; scale.setPointerCapture(e.pointerId); slide(e); });
  scale.addEventListener('pointermove', (e) => { if (sliding) slide(e); });
  scale.addEventListener('pointerup', () => { sliding = false; });
  scale.addEventListener('pointercancel', () => { sliding = false; });

  return {
    el: screen,
    update() {
      const was = line.length ? current() : null;
      line = STATIONS.filter((s) => !at(s).talk).sort((a, b) => at(a).t - at(b).t || a.slot - b.slot);
      if (talking !== null && !at(bySlot(talking)).talk) talking = null;
      if (was && line.includes(was) && talking === null) pos = line.indexOf(was);
      pos = clamp(pos, 0, line.length - 1);
      talkWho.replaceChildren(...talkers().map((s) => {
        const f = faceButton(s, () => { talking = talking === s.slot ? null : s.slot; layout(); dress(f, talking === s.slot); });
        dress(f, talking === s.slot);
        return f;
      }));
      layout();
    },
    pick(slot) {
      const i = line.indexOf(bySlot(slot));
      if (i >= 0) { talking = null; pos = i; }
    },
  };
}

/* ==== B: two knobs round the back. Say what you want; somebody steps out of the speaker ========= */
function ideaB() {
  const want = { t: 70, d: 80 };
  let words = false;
  let chosen = null;
  let shownBest = null;
  const card = makeCard();
  const speaker = el('div', { class: 'speaker' });
  const faces = new Map();
  for (const s of STATIONS) {
    const f = faceButton(s, () => { chosen = s.slot; layout(); }, true);
    f.hidden = true;
    faces.set(s.slot, f);
    speaker.append(f);
  }

  const knobs = ['t', 'd'].map((axis) => {
    const ridges = Array.from({ length: 28 }, (_, i) => `<circle cx="${(60 + 41 * Math.sin((i * Math.PI) / 14)).toFixed(1)}" cy="${(60 - 41 * Math.cos((i * Math.PI) / 14)).toFixed(1)}" r="4" fill="#b9a77f"/>`).join('');
    const marks = [-135, -90, -45, 0, 45, 90, 135].map((a) => `<path d="M60 3v7" transform="rotate(${a} 60 60)" fill="none"/>`).join('');
    const knob = el('div', {
      class: 'knob', tabindex: 0, role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': 100,
      'aria-label': axis === 't' ? 'Cup of tea to boilermaker' : 'Know the tune to what is this',
      html: `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${ink}>${marks}<g class="turns">${ridges}<circle cx="60" cy="60" r="41"/><circle cx="60" cy="60" r="31"/><path d="M60 32v19" stroke-width="7"/></g></g></svg>`,
    });
    const set = (v) => {
      want[axis] = clamp(v, 0, 100);
      chosen = null;
      layout();
    };
    let drag = null;
    knob.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, v: want[axis], moved: 0 }; knob.setPointerCapture(e.pointerId); });
    knob.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const by = e.clientX - drag.x - (e.clientY - drag.y);
      drag.moved = Math.max(drag.moved, Math.abs(by));
      if (drag.moved > 4) set(drag.v + by * 0.7);
    });
    knob.addEventListener('pointerup', (e) => {
      if (drag && drag.moved <= 4) {
        const box = knob.getBoundingClientRect();
        set(want[axis] + (e.clientX < box.left + box.width / 2 ? -12 : 12));
      }
      drag = null;
    });
    knob.addEventListener('pointercancel', () => { drag = null; });
    knob.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
      if (step) { e.preventDefault(); set(want[axis] + step); }
    });
    return { axis, knob };
  });
  const knobBox = (k, low, high) => el('div', { class: 'knobbox' }, k.knob,
    el('div', { class: 'words' }, el('span', { html: low }), el('span', { html: high })));

  const music = el('button', { type: 'button', onclick: () => { words = false; chosen = null; layout(); } }, 'Music');
  const talk = el('button', { type: 'button', onclick: () => { words = true; chosen = null; layout(); } }, 'Talk');
  const panel = el('div', { class: 'back-panel' },
    ...['left:6px;top:6px', 'right:6px;top:6px', 'left:6px;bottom:6px', 'right:6px;bottom:6px'].map((p) => el('span', { class: 'screw', style: p })),
    el('div', { class: 'knobs' },
      knobBox(knobs[0], `${PIC.tea}Cup of tea`, `${PIC.boil}Boiler&shy;maker`),
      knobBox(knobs[1], `${PIC.tune}Know the tune`, `${PIC.what}What is this?`)),
    el('div', { class: 'lever', role: 'group', 'aria-label': 'Music or talk' }, music, talk),
    speaker);
  const screen = el('section', { class: 'screen' }, head('More', 'Round the back'), panel, card.el);

  // How far a station is from what was asked. One that roams reaches further.
  const far = (s) => Math.max(0, Math.hypot(at(s).t - want.t, at(s).d - want.d) - (s.roam - 1) * 4);

  function layout() {
    for (const { axis, knob } of knobs) {
      knob.querySelector('.turns').setAttribute('transform', `rotate(${-135 + want[axis] * 2.7} 60 60)`);
      knob.setAttribute('aria-valuenow', Math.round(want[axis]));
      knob.style.opacity = words ? 0.45 : 1;
    }
    music.setAttribute('aria-pressed', String(!words));
    talk.setAttribute('aria-pressed', String(words));
    const found = words ? talkers() : STATIONS.filter((s) => !at(s).talk).sort((a, b) => far(a) - far(b)).slice(0, 3);
    const main = found.find((s) => s.slot === chosen) ?? found[0];
    const others = found.filter((s) => s !== main).slice(0, 2);
    for (const s of STATIONS) {
      const f = faces.get(s.slot);
      const place = s === main ? -1 : others.indexOf(s);
      f.hidden = s !== main && place < 0;
      f.classList.toggle('big', s === main);
      f.classList.toggle('small', s !== main);
      f.style.left = s === main ? '50%' : place === 0 ? '13%' : '87%';
      f.style.top = s === main ? '47%' : '62%';
      dress(f, s === main);
    }
    if (main && shownBest !== main.slot) {
      const f = faces.get(main.slot);
      f.classList.remove('pop');
      void f.offsetWidth;
      f.classList.add('pop');
      shownBest = main.slot;
    }
    card.show(main, main ? {} : { empty: 'Nobody is talking.' });
  }
  return { el: screen, update: layout, pick: (slot) => { chosen = slot; } };
}

/* ==== C: the other map. The faces walk from their cities to where their sound lives ============ */
function ideaC() {
  let mode = 'where';
  let sel = null;
  let you = null;
  let dragging = false;
  const card = makeCard();
  const faces = new Map();
  const field = el('div', { class: 'field' });
  const lands = el('svg', {});
  const coast = `<svg class="ground" preserveAspectRatio="xMidYMid meet" viewBox="0 0 ${COUNTRY.wide} ${COUNTRY.high}" aria-hidden="true"><path d="${COUNTRY.COAST}" fill="#f7f0df" stroke="#2a1a2e" stroke-width="7" stroke-linejoin="round"/><path d="${COUNTRY.LAKES}" fill="#e6e8df" stroke="#2a1a2e" stroke-width="4"/><path d="${COUNTRY.STATE_LINES}" fill="none" stroke="#b9a77f" stroke-width="3"/></svg>`;
  // A country of our own: hills of records to the north, a soft shore everywhere.
  const island = 'M50 34C90 6 130 40 180 24S262 4 300 34s62 18 56 74-22 66-6 118 16 92-14 132 8 74-46 88-84-14-128 2-118 18-134-28 14-66 0-112S-6 232 14 180 4 112 24 76 30 48 50 34z';
  const hill = (x, y, s) => `<path d="M${x} ${y}q${s} ${-s * 1.7} ${s * 2} 0" fill="none" stroke="#b9a77f" stroke-width="3" stroke-linecap="round"/>`;
  const trail = 'M183 92C150 150 232 190 180 240S128 330 190 392';
  const own = `<svg class="ground" preserveAspectRatio="none" viewBox="0 0 366 460" aria-hidden="true"><path d="${island}" fill="#f7f0df" stroke="#2a1a2e" stroke-width="3"/>${[[64, 92, 16], [88, 84, 20], [240, 80, 18], [268, 92, 22], [118, 66, 12], [300, 110, 12], [72, 340, 9], [272, 350, 9]].map((h) => hill(...h)).join('')}<path d="${trail}" fill="none" stroke="#b9a77f" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/></svg>`;
  field.innerHTML = coast + own;
  const [map, land] = field.children;
  const post = {
    north: el('div', { class: 'post north' }), south: el('div', { class: 'post south' }),
    west: el('div', { class: 'post west' }), east: el('div', { class: 'post east' }),
  };
  const walks = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  walks.setAttribute('class', 'walks');
  const halo = el('div', { class: 'halo' });
  const ghost = el('div', { class: 'ghost' });
  const dot = el('div', { class: 'youdot' });
  field.append(...Object.values(post), walks, halo, ghost, dot);
  for (const s of STATIONS) {
    const f = faceButton(s, (e) => { if (e.detail === 0) choose(s.slot); }, true);
    faces.set(s.slot, f);
    field.append(f);
  }
  const shelfName = el('span', {});
  const shelfWho = el('div', { class: 'who' });
  const shelf = el('div', { class: 'shelf' }, el('span', { html: PIC.radio, style: 'width:42px' }), shelfName, shelfWho);
  const where = el('button', { type: 'button', onclick: () => turn('where') }, 'Where they are');
  const sound = el('button', { type: 'button', onclick: () => turn('sound') }, 'How they sound');
  const screen = el('section', { class: 'screen' },
    head('Deck', 'Map'),
    el('div', { class: 'switch', role: 'group', 'aria-label': 'Which map' }, where, sound),
    field, shelf, card.el);

  // Where each face stands, nudged apart so that nobody covers anybody.
  function spread(spots, gap, box) {
    for (let n = 0; n < 160; n++) {
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i];
        const b = spots[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 0.1) { dx = 1; dy = 0.3; }
        const push = (gap - d) / 2 / Math.hypot(dx, dy);
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
      for (const p of spots) { p.x = clamp(p.x, box[0], box[2]); p.y = clamp(p.y, box[1], box[3]); }
    }
    return spots;
  }
  const honest = (s) => state.ends === 'ours' || s.c !== null;
  function places(home) {
    const W = field.clientWidth;
    const H = field.clientHeight;
    if (mode === 'where') {
      const k = Math.min(W / COUNTRY.wide, H / COUNTRY.high);
      const left = (W - COUNTRY.wide * k) / 2;
      const top = (H - COUNTRY.high * k) / 2;
      return spread(STATIONS.map((s) => ({ s, x: left + s.at.x * k, y: top + s.at.y * k })), 33, [20, 20, W - 20, H - 26]);
    }
    // At home, everybody is where they usually are. Otherwise, where this hour has them.
    const spot = (s) => (home ? s : at(s));
    const here = STATIONS.filter((s) => (home ? !s.talk : !at(s).talk) && honest(s));
    return spread(here.map((s) => ({
      s,
      x: 66 + ((state.ends === 'ours' ? spot(s).t : s.c) / 100) * (W - 132),
      y: 60 + (1 - spot(s).d / 100) * (H - 126),
    })), 49, [50, 56, W - 50, H - 66]);
  }

  function choose(slot) {
    sel = slot;
    const p = places(false).find((o) => o.s.slot === slot);
    if (p) you = { x: p.x / field.clientWidth, y: p.y / field.clientHeight };
    layout();
  }
  function turn(to) {
    mode = to;
    you = null;
    layout();
    syncBar();
  }

  function layout() {
    const W = field.clientWidth;
    const H = field.clientHeight;
    if (!W) return;
    where.setAttribute('aria-pressed', String(mode === 'where'));
    sound.setAttribute('aria-pressed', String(mode === 'sound'));
    map.style.opacity = mode === 'where' ? 1 : 0;
    land.style.opacity = mode === 'sound' ? 1 : 0;
    const ours = state.ends === 'ours';
    post.north.innerHTML = `${PIC.what}What is this?`;
    post.south.innerHTML = `Know the tune${PIC.tune}`;
    post.west.innerHTML = ours ? `${PIC.tea}Cup of tea` : `${PIC.classical}Classical`;
    post.east.innerHTML = ours ? `${PIC.boil}Boilermaker` : `${PIC.rock}Rock`;
    for (const p of Object.values(post)) p.style.opacity = mode === 'sound' ? 1 : 0;

    const now = places(false);
    for (const s of STATIONS) {
      const f = faces.get(s.slot);
      const p = now.find((o) => o.s === s);
      f.hidden = !p;
      if (p) f.style.transform = `translate(${p.x}px, ${p.y}px) scale(${mode === 'where' ? 0.82 : 1})`;
      f.querySelector('.tag').hidden = mode === 'where' && sel !== s.slot;
      dress(f, sel === s.slot);
    }
    const off = mode === 'sound' ? STATIONS.filter((s) => at(s).talk || !honest(s)) : [];
    shelf.style.visibility = mode === 'sound' ? 'visible' : 'hidden';
    shelfName.textContent = ours ? 'Talking' : 'Neither';
    shelfWho.replaceChildren(...off.map((s) => {
      const f = faceButton(s, () => { sel = s.slot; you = null; layout(); });
      dress(f, sel === s.slot);
      return f;
    }));

    // A dotted walk from where a station usually stands to where its programme has it.
    const home = mode === 'sound' && ours ? places(true) : [];
    walks.innerHTML = now.map((p) => {
      const h = home.find((o) => o.s === p.s);
      if (!h || !at(p.s).away || Math.hypot(h.x - p.x, h.y - p.y) < 12) return '';
      return `<circle cx="${h.x}" cy="${h.y}" r="7" fill="${lip(p.s)}" stroke="#2a1a2e" stroke-width="2"/><path d="M${h.x} ${h.y}L${p.x} ${p.y}" stroke="#2a1a2e" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round"/>`;
    }).join('');
    ghost.hidden = true;

    const p = now.find((o) => o.s.slot === sel);
    halo.hidden = !p || mode === 'where';
    if (!halo.hidden) {
      const size = 44 + p.s.roam * 28;
      Object.assign(halo.style, { width: `${size}px`, height: `${size}px`, margin: `${-size / 2}px 0 0 ${-size / 2}px`, background: neon(p.s), transform: `translate(${p.x}px, ${p.y}px)` });
    }
    const here = you ?? (mode === 'where' ? youAtHome() : { x: 0.5, y: 0.52 });
    dot.style.transform = `translate(${here.x * W}px, ${here.y * H}px)`;
    dot.hidden = !dragging && !!p && (!you || Math.hypot(here.x * W - p.x, here.y * H - p.y) < 22);
    const s = sel === null ? null : bySlot(sel);
    const roams = s && mode === 'sound' && s.roam >= 4 ? 'Roams widely: the ring is how far' : undefined;
    card.show(s, s ? { line: at(s).away ? undefined : roams } : { empty: 'Drag the dot.' });
  }
  // The listener's own dot, as on the signal map: a made-up one, near Atlanta.
  function youAtHome() {
    const W = field.clientWidth;
    const H = field.clientHeight;
    const k = Math.min(W / COUNTRY.wide, H / COUNTRY.high);
    return { x: ((W - COUNTRY.wide * k) / 2 + 700 * k) / W, y: ((H - COUNTRY.high * k) / 2 + 445 * k) / H };
  }

  const follow = (e) => {
    const box = field.getBoundingClientRect();
    const x = clamp(e.clientX - box.left - field.clientLeft, 8, field.clientWidth - 8);
    const y = clamp(e.clientY - box.top - field.clientTop, 8, field.clientHeight - 8);
    you = { x: x / field.clientWidth, y: y / field.clientHeight };
    const near = places(false).reduce((best, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best));
    sel = near.s.slot;
    layout();
  };
  field.addEventListener('pointerdown', (e) => {
    const slot = e.target.closest('.face')?.dataset.slot;
    if (slot) { choose(Number(slot)); return; }
    dragging = true;
    field.setPointerCapture(e.pointerId);
    follow(e);
  });
  field.addEventListener('pointermove', (e) => { if (dragging) follow(e); });
  const lift = () => { dragging = false; layout(); };
  field.addEventListener('pointerup', lift);
  field.addEventListener('pointercancel', lift);

  return {
    el: screen,
    update: layout,
    pick: (slot) => { sel = slot; you = null; },
    turn: (to) => { mode = to; },
    mode: () => mode,
  };
}

/* ==== D: indoors. No ends at all: a house, and everybody is in the room where they belong ====== */
const ROOMS = {
  attic: ['Attic', 'in the attic', PIC.crates],
  music: ['Music room', 'at the piano', PIC.piano],
  bed: ['Bedroom', 'in the bedroom', PIC.bed],
  front: ['Front room', 'in the front room', PIC.sofa],
  kitchen: ['Kitchen', 'in the kitchen', PIC.kettle],
  cellar: ['Cellar', 'down in the cellar', PIC.horn],
  party: ['Party', 'at the party', PIC.ball],
  porch: ['Porch', 'out on the porch', PIC.chair],
  garage: ['Garage', 'in the garage', PIC.amp],
};
function ideaD() {
  let sel = null;
  let lit = null;
  const card = makeCard();
  const faces = new Map();
  const rooms = new Map();
  const room = (id, grow = 1) => {
    const [name, , pic] = ROOMS[id];
    const node = el('button', {
      class: 'room', type: 'button', style: `flex:${grow}`, 'aria-label': name,
      // Knock again and the next one in that room comes to the door.
      onclick: () => {
        const inside = STATIONS.filter((s) => at(s).room === id);
        const next = inside[(inside.findIndex((s) => s.slot === sel) + 1) % inside.length];
        lit = id;
        sel = next ? next.slot : null;
        layout();
      },
      html: `<span class="label">${name}</span>${pic}`,
    });
    rooms.set(id, node);
    return node;
  };
  const house = el('div', { class: 'house' },
    el('div', { html: '<svg class="roof" viewBox="0 0 366 30" preserveAspectRatio="none" aria-hidden="true"><path d="M3 29L60 3h246l57 26z" fill="#b9a77f" stroke="#2a1a2e" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>' }),
    el('div', { class: 'floor attic' }, room('attic')),
    el('div', { class: 'floor' }, room('music'), room('bed')),
    el('div', { class: 'floor' }, room('front', 2.1), room('kitchen')),
    el('div', { class: 'floor cellar' }, room('cellar', 0.85), room('party', 1.15)),
    el('div', { class: 'floor outside' }, room('porch'), room('garage')));
  for (const s of STATIONS) {
    const f = faceButton(s, () => { sel = s.slot; lit = at(s).room; layout(); }, true);
    faces.set(s.slot, f);
    house.append(f);
  }
  const screen = el('section', { class: 'screen' }, head('Map', 'Indoors'), house, card.el);

  function layout() {
    if (!house.clientWidth) return;
    for (const [id, node] of rooms) {
      node.setAttribute('aria-pressed', String(lit === id));
      const inside = STATIONS.filter((s) => at(s).room === id);
      const x = node.offsetLeft + 3;
      const y = node.offsetTop + 3;
      const w = node.offsetWidth - 6;
      const h = node.offsetHeight - 6;
      const across = inside.length * 38 <= w ? inside.length : Math.ceil(inside.length / 2);
      const down = across ? Math.ceil(inside.length / across) : 0;
      inside.forEach((s, i) => {
        const f = faces.get(s.slot);
        const step = Math.min(46, w / across);
        const px = x + (w - step * across) / 2 + step * (i % across) + (step - 40) / 2;
        const py = down > 1 ? y + 4 + Math.floor(i / across) * (h - 50) : y + h - 48;
        const to = `translate(${px}px, ${Math.max(y, py)}px)`;
        if (f.style.transform && f.style.transform !== to && !still.matches) {
          f.classList.add('walking');
          setTimeout(() => f.classList.remove('walking'), 850);
        }
        f.style.transform = to;
        dress(f, sel === s.slot);
        // A lit room: everybody in it sings.
        if (lit === id && sel !== s.slot && !f.sings) { f.sings = true; f.firstElementChild.outerHTML = s.sing; }
      });
    }
    const s = sel === null ? null : bySlot(sel);
    card.show(s, s ? { place: ROOMS[at(s).room][1], line: at(s).room !== s.room ? 'Walked in for this programme' : undefined } : { empty: 'Knock on a room.' });
  }
  return { el: screen, update: layout, pick: (slot) => { sel = slot; lit = at(bySlot(slot)).room; } };
}

/* ---- The drawing's own controls, and the hash a picture is taken from ------------------------- */
const ideas = { a: ['A Dial', ideaA()], b: ['B Knobs', ideaB()], c: ['C Map', ideaC()], d: ['D House', ideaD()] };
const tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Which idea' },
  ...Object.entries(ideas).map(([id, [name]]) => el('button', { type: 'button', 'data-idea': id, onclick: () => { state.idea = id; draw(); } }, name)));
const hours = el('select', { 'aria-label': 'Which hour', onchange: (e) => { state.hour = Number(e.target.value); draw(); } },
  ...HOURS.map((h, i) => el('option', { value: i }, h.label)));
const ends = el('select', { 'aria-label': 'Which ends', onchange: (e) => { state.ends = e.target.value; if (state.ends !== 'ours') ideas.c[1].turn('sound'); draw(); } },
  el('option', { value: 'ours' }, 'Tea / Boilermaker'),
  el('option', { value: 'classical' }, 'Classical / Rock'));
const syncBar = () => { ends.hidden = state.idea !== 'c'; };
function draw() {
  for (const [id, [, idea]] of Object.entries(ideas)) idea.el.hidden = id !== state.idea;
  for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.idea === state.idea));
  syncBar();
  ideas[state.idea][1].update();
}

document.getElementById('app').append(
  el('div', { class: 'sketch' }, tabs, el('div', { class: 'picks' }, hours, ends), el('p', { class: 'note' }, 'Drawing. Places are opinion. Nothing plays.')),
  ...Object.values(ideas).map(([, idea]) => idea.el));

// e.g. page.html#c,sound,hour=sat9,pick=12,play
function fromHash() {
  const words = location.hash.slice(1).split(',').filter(Boolean);
  for (const w of words) {
    const [k, v] = w.split('=');
    if (ideas[k]) state.idea = k;
    if (k === 'hour') state.hour = Math.max(0, HOURS.findIndex((h) => h.id === v));
    if (k === 'classical') state.ends = 'classical';
  }
  hours.value = state.hour;
  ends.value = state.ends;
  draw();
  if (words.includes('sound')) ideas.c[1].turn('sound');
  for (const w of words) {
    const [k, v] = w.split('=');
    if (k === 'pick') ideas[state.idea][1].pick(Number(v));
    if (k === 'play') state.playing = Number(v);
  }
  draw();
}
addEventListener('hashchange', fromHash);
addEventListener('resize', draw);
document.fonts.ready.then(draw);
fromHash();
