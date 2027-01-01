// What runs inside the page. It is put into every document before the page's own script, and hangs
// everything on window.__design:
//
//   settle()              resolves when the page has stopped changing
//   measure(options)      every fault it can see now, as { check, page?, sel, text, by }
//   mark() and moved()    remember where every fixed thing is, then say what moved or changed size
//
// It reads and never changes the page, except that it scrolls nothing and presses nothing.
(() => {
  // The marker a rule puts beside `overflow: hidden` when it cuts text on purpose. Registered here
  // as one that is not inherited, so that it speaks for its own element only.
  try {
    CSS.registerProperty({ name: '--may-cut', syntax: '*', inherits: false });
  } catch {
    // already registered
  }

  let TAP = 40; // less on a page that is zoomed in
  const TAILS = 'Égjpqy,';
  const styles = new WeakMap();
  const cs = (el) => {
    let s = styles.get(el);
    if (!s) {
      s = getComputedStyle(el);
      styles.set(el, s);
    }
    return s;
  };
  const px = (v) => Number.parseFloat(v) || 0;
  const round = (n) => Math.round(n * 10) / 10;

  // ---- names -------------------------------------------------------------------------------

  // Classes of the shared parts: alone, they do not say which piece this is.
  const SHARED = /^(key|well|readout|led|icon|panel|link-row|visually-hidden)$/;
  const nameOf = (el) => {
    const classes = [...el.classList];
    return classes.length ? `.${classes.join('.')}` : el.tagName.toLowerCase();
  };
  function selector(el) {
    const own = nameOf(el);
    if (el.classList.length && [...el.classList].some((c) => !SHARED.test(c))) return own;
    let up = el.parentElement;
    while (up && ![...up.classList].some((c) => !SHARED.test(c))) up = up.parentElement;
    return up ? `${nameOf(up)} ${own}` : own;
  }

  // ---- what is on show ---------------------------------------------------------------------

  const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [role="radio"]';
  const shown = (el) =>
    !el.closest('[inert], .visually-hidden') &&
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  const isBlockFor = (el, position) => {
    const s = cs(el);
    if (s.transform !== 'none' || s.filter !== 'none' || s.containerType !== 'normal') return true;
    return position === 'absolute' && s.position !== 'static';
  };

  /** Every box that cuts or scrolls what is inside `el`, from the inside out. */
  let clipCache = new WeakMap();
  function clippers(el) {
    const known = clipCache.get(el);
    if (known) return known;
    const list = [];
    let escaping = null; // the position of a box that has left its parents' overflow behind
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      if (escaping && isBlockFor(up, escaping)) escaping = null;
      if (escaping) continue;
      const s = cs(up);
      const { overflowX: x, overflowY: y } = s;
      const cuts = x !== 'visible' || y !== 'visible';
      if (cuts && s.display !== 'inline' && s.display !== 'contents') {
        const r = up.getBoundingClientRect();
        const kind = (v) =>
          v === 'visible' ? null : v === 'hidden' || v === 'clip' ? 'cut' : 'scroll';
        list.push({
          el: up,
          x: kind(x),
          y: kind(y),
          left: r.left + px(s.borderLeftWidth),
          right: r.right - px(s.borderRightWidth),
          top: r.top + px(s.borderTopWidth),
          bottom: r.bottom - px(s.borderBottomWidth),
          may: s.getPropertyValue('--may-cut').trim(),
          ellipsis: s.textOverflow === 'ellipsis',
        });
      }
      if (s.position === 'absolute' || s.position === 'fixed') escaping = s.position;
    }
    clipCache.set(el, list);
    return list;
  }

  // ---- letters -----------------------------------------------------------------------------

  const pen = document.createElement('canvas').getContext('2d');
  const inks = new Map();
  /** How far the letters of `text` really reach from their baseline and their start, in px. */
  function ink(el, text) {
    const s = cs(el);
    const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const said =
      s.textTransform === 'uppercase'
        ? text.toUpperCase()
        : s.textTransform === 'lowercase'
          ? text.toLowerCase()
          : text;
    const key = `${font}|${s.letterSpacing}|${said}`;
    let m = inks.get(key);
    if (!m) {
      pen.font = font;
      pen.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
      const t = pen.measureText(said);
      // The letters are measured large and scaled back: a phone rounds each one to a whole px, which
      // made É 16 px tall where it is drawn 14.8. (The line's own box really is rounded.)
      const large = 20;
      pen.font = font.replace(s.fontSize, `${Number.parseFloat(s.fontSize) * large}px`);
      pen.letterSpacing = `${Number.parseFloat(pen.letterSpacing) * large}px`;
      const drawn = pen.measureText(said);
      m = {
        up: drawn.actualBoundingBoxAscent / large,
        down: drawn.actualBoundingBoxDescent / large,
        right: drawn.actualBoundingBoxRight / large,
        ascent: Math.round(t.fontBoundingBoxAscent),
        height: Math.round(t.fontBoundingBoxAscent) + Math.round(t.fontBoundingBoxDescent),
      };
      inks.set(key, m);
    }
    return m;
  }

  /** How much larger or smaller than its own px an element is drawn (`zoom`, `scale`, `transform`). */
  function drawnAt(el) {
    let by = el.currentCSSZoom ?? 1;
    for (let at = el; at; at = at.parentElement) {
      const s = cs(at);
      if (s.transform !== 'none') {
        const m = new DOMMatrix(s.transform);
        by *= Math.hypot(m.a, m.b);
      }
      if (s.scale !== 'none') by *= Number.parseFloat(s.scale);
    }
    return by;
  }

  /** The part of a text node that is drawn on the line whose box is `rect`. */
  function lineText(node, rect) {
    const range = document.createRange();
    let text = '';
    for (let i = 0; i < node.data.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (
        r &&
        Math.abs(r.top - rect.top) < 1 &&
        r.left >= rect.left - 1 &&
        r.right <= rect.right + 1
      )
        text += node.data[i];
    }
    return text;
  }

  /** Every line of text on show under `root`: its element, its box, and its words when asked. */
  function linesIn(root) {
    const out = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement;
      if (!node.data.trim() || !el || el instanceof SVGElement || !shown(el)) continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width < 0.5) continue;
        let words;
        out.push({
          el,
          node,
          rect,
          get text() {
            words ??= lineText(node, rect);
            return words;
          },
          /** The box of the letters themselves, not of the line. */
          get ink() {
            return this.inkOf(this.text);
          },
          /** The same for other words in its place. */
          inkOf(said) {
            const m = ink(el, said);
            // Only the baseline goes by the height of the line: a phone rounds that height in its
            // own px, so it is no measure of how large the letters are.
            const base = rect.top + m.ascent * (m.height ? rect.height / m.height : 1);
            const scale = drawnAt(el);
            return {
              top: base - m.up * scale,
              bottom: base + m.down * scale,
              right: Math.max(rect.right, rect.left + m.right * scale),
            };
          },
        });
      }
    }
    return out;
  }
  const quote = (text) => {
    const t = text.trim().replace(/\s+/g, ' ');
    return `"${t.length > 34 ? `${t.slice(0, 32)}...` : t}"`;
  };

  // ---- colour ------------------------------------------------------------------------------

  const paint = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext(
    '2d',
    { willReadFrequently: true },
  );
  const rgbas = new Map();
  function rgba(colour) {
    let c = rgbas.get(colour);
    if (!c) {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = '#000';
      paint.fillStyle = colour;
      paint.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
      c = [r, g, b, a / 255];
      rgbas.set(colour, c);
    }
    return c;
  }
  const over = (top, under, alpha = top[3]) => [
    ...[0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)),
    1,
  ];
  const light = ([r, g, b]) => {
    const f = (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => {
    const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const COLOURS =
    /(?:rgba?|hsla?|oklch|oklab|lab|lch|color|color-mix)\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{3,8}/gi;
  const SPECKLE = /radial-gradient\((?:[^()]|\([^()]*\))*? 1px, [^)]*\) 1\.2px\)/g;
  /** Every plain colour that can be behind `el`: each colour of a gradient counts. */
  function grounds(el) {
    const layers = [];
    let alpha = 1;
    let solid = false;
    for (let up = el; up && !solid; up = up.parentElement) {
      const s = cs(up);
      const image = s.backgroundImage;
      // The faceplate's speckle is dots of 1 px on the plain colour under it, not a ground, whether
      // it stands alone or under the fades at the faceplate's two ends (--faceplate-paint).
      const paint = image.replace(SPECKLE, '');
      const stops = paint.includes('gradient(') ? (paint.match(COLOURS) ?? []).map(rgba) : [];
      if (stops.length && !image.startsWith('radial-gradient')) {
        layers.push(stops);
        solid = stops.every((c) => c[3] > 0.98);
      }
      if (!solid) {
        const c = rgba(s.backgroundColor);
        if (c[3] > 0) layers.push([c]);
        solid = c[3] > 0.98;
      }
    }
    for (let up = el; up; up = up.parentElement) alpha *= Number(cs(up).opacity);
    let behind = [[255, 255, 255, 1]];
    for (const layer of layers.reverse()) {
      behind = layer.flatMap((c) => behind.map((b) => over(c, b))).slice(0, 24);
    }
    return { behind, alpha };
  }

  // ---- the checks --------------------------------------------------------------------------

  function checkText(lines, add) {
    for (const line of lines) {
      const { el, rect } = line;
      let hidden = false;
      // Inside a box that scrolls, what is out of sight can be reached: only its own boxes count.
      const scrolls = { x: false, y: false };
      for (const box of clippers(el)) {
        if (hidden || (scrolls.x && scrolls.y)) break;
        if (box.right - box.left <= 1 || box.bottom - box.top <= 1) break; // folded away
        const where = box.el === el ? selector(el) : `${selector(el)} in ${selector(box.el)}`;
        const cutsY = box.y === 'cut' && !scrolls.y;
        const cutsX = box.x && !scrolls.x;
        scrolls.x ||= box.x === 'scroll';
        scrolls.y ||= box.y === 'scroll';
        if (cutsY && (rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5)) {
          const letters = line.ink;
          const tall = letters.bottom - letters.top;
          let above = box.top - letters.top;
          let below = letters.bottom - box.bottom;
          if (above >= tall - 0.75 || below >= tall - 0.75) {
            // A whole line that is not shown: fine where a long text is meant to be shortened.
            hidden = true;
            if (!box.may) add('short', where, `a whole line is hidden: ${quote(line.text)}`, tall);
            continue;
          }
          // The next song may have the tails and accents that this one does not: the bug that was
          // missed showed on "Chilly." and never on the sample's "Music".
          const real = Math.max(above, below) > 0.75;
          // (A mark of three letters or fewer is the page's own, and has none.)
          if (!real && line.text.trim().length > 3) {
            const worst = line.inkOf(TAILS);
            above = box.top - worst.top;
            below = worst.bottom - box.bottom;
          }
          if (Math.max(above, below) > 0.75) {
            const by = Math.max(above, below);
            add(
              'letters',
              where,
              `${real ? 'letters are' : 'a tail or an accent would be'} cut ${round(by)} px at the ${above > below ? 'top' : 'bottom'}: ${quote(line.text)}`,
              by,
            );
          }
        }
        if (hidden || !cutsX) continue;
        const near = rect.right > box.right - 4;
        const right = near && box.x === 'cut' ? line.ink.right : rect.right;
        const by = Math.max(right - box.right, box.left - rect.left);
        const meant = box.may && (box.x === 'scroll' || box.ellipsis || box.may === 'moving');
        if (by > 0.75 && !meant) {
          const how = box.x === 'scroll' ? 'is wider than its scrolling box' : 'cut at the side';
          add('short', where, `${how} by ${round(by)} px: ${quote(line.text)}`, by);
        }
        if (by > 0.75) break;
      }
    }
  }

  /** Letters that spill out of the plate (anything with a border or a ground) they sit on. */
  function checkSpill(lines, add) {
    for (const line of lines) {
      let plate = line.el;
      while (plate && plate !== document.body) {
        const s = cs(plate);
        if (s.position === 'absolute' && plate === line.el && px(s.borderTopWidth) === 0) {
          plate = null; // placed over something by hand
          break;
        }
        if (
          s.display !== 'inline' &&
          (px(s.borderTopWidth) > 0 || rgba(s.backgroundColor)[3] > 0.5)
        )
          break;
        plate = plate.parentElement;
      }
      if (!plate || plate === document.body) continue;
      // Inside the plate's border: letters that run over its wall are out, though they may stay
      // inside its outer edge (the Screensaver row's title, #511).
      const outer = plate.getBoundingClientRect();
      const walls = cs(plate);
      const r = {
        left: outer.left + px(walls.borderLeftWidth),
        right: outer.right - px(walls.borderRightWidth),
        top: outer.top + px(walls.borderTopWidth),
        bottom: outer.bottom - px(walls.borderBottomWidth),
      };
      const { rect } = line;
      if (
        rect.right <= r.right &&
        rect.left >= r.left &&
        rect.top >= r.top &&
        rect.bottom <= r.bottom
      )
        continue;
      const letters = line.ink;
      const by = Math.max(
        rect.right - r.right,
        r.left - rect.left,
        letters.bottom - r.bottom,
        r.top - letters.top,
      );
      // A box that cuts or scrolls lets nothing out: checkText has looked at it.
      if (by > 1 && !clippers(line.el).some((c) => plate.contains(c.el))) {
        add(
          'spill',
          `${selector(line.el)} out of ${selector(plate)}`,
          `letters spill ${round(by)} px out of their box: ${quote(line.text)}`,
          by,
        );
      }
    }
  }

  function checkImages(root, add) {
    for (const img of root.querySelectorAll('img')) {
      if (!shown(img) || !img.naturalWidth) continue;
      const box = img.getBoundingClientRect();
      const s = cs(img);
      const w = box.width - px(s.paddingLeft) - px(s.paddingRight);
      const h = box.height - px(s.paddingTop) - px(s.paddingBottom);
      const shape = img.naturalWidth / img.naturalHeight;
      let [pw, ph] = [w, h];
      if (s.objectFit === 'contain' || s.objectFit === 'scale-down') {
        pw = Math.min(w, h * shape);
        ph = pw / shape;
      } else if (s.objectFit === 'cover') {
        // fills its box; what is outside is cut on purpose
      } else if (h > 0 && Math.abs(w / h / shape - 1) > 0.03) {
        add(
          'stretched',
          selector(img),
          `stretched: drawn ${round(w)}x${round(h)}, really ${img.naturalWidth}x${img.naturalHeight}`,
          1,
        );
      }
      let frame = img.parentElement;
      while (frame && !px(cs(frame).borderTopWidth) && rgba(cs(frame).backgroundColor)[3] === 0)
        frame = frame.parentElement;
      if (!frame) continue;
      const fill = Math.max(pw / frame.clientWidth, ph / frame.clientHeight);
      const said = `picture ${round(pw)}x${round(ph)} in a frame of ${frame.clientWidth}x${frame.clientHeight}`;
      if (fill < 0.85)
        add('small', selector(img), `much smaller than its frame: ${said}`, 1 - fill);
      if (pw > frame.clientWidth + 1 || ph > frame.clientHeight + 1)
        add('large', selector(img), `larger than its frame: ${said}`, fill);
    }
  }

  /** How much of the page around an element's middle answers a tap for it (a ::before may help). */
  function tapSize(el, r) {
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    const mine = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (hit === el || el.contains(hit));
    };
    if (!mine(cx, cy)) return [r.width, r.height];
    const reach = (dx, dy) => {
      let n = 0;
      while (n < TAP / 2 && mine(cx + dx * (n + 0.5), cy + dy * (n + 0.5))) n += 0.5;
      return n;
    };
    return [
      Math.max(r.width, reach(1, 0) + reach(-1, 0)),
      Math.max(r.height, reach(0, 1) + reach(0, -1)),
    ];
  }

  function checkTargets(root, add) {
    for (const el of root.querySelectorAll(INTERACTIVE)) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= TAP - 0.1 && r.height >= TAP - 0.1) continue;
      // A label is part of its field's target.
      const label = el.closest('label')?.getBoundingClientRect();
      const [w, h] = tapSize(el, r).map((n, i) =>
        Math.max(n, label ? [label.width, label.height][i] : 0),
      );
      if (w >= TAP - 0.6 && h >= TAP - 0.6) continue;
      add(
        'tap',
        selector(el),
        `tap target ${round(w)}x${round(h)}, under ${TAP}`,
        TAP - Math.min(w, h),
      );
    }
  }

  const fading = (el) => {
    for (let up = el; up; up = up.parentElement) {
      if (Number(cs(up).opacity) < 1 && up.getAnimations().some((a) => a.playState === 'running'))
        return true;
    }
    return false;
  };

  function checkContrast(lines, add) {
    const seen = new Set();
    for (const { el, node } of lines) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.closest(':disabled, [aria-disabled="true"]')) continue; // washed out on purpose
      if (fading(el)) continue; // on its way in or out: what it comes to rest on is what counts
      const s = cs(el);
      const { behind, alpha } = grounds(el);
      const ink = rgba(s.color);
      const ratio = Math.min(...behind.map((b) => contrast(over(ink, b, ink[3] * alpha), b)));
      const size = px(s.fontSize);
      const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
      if (ratio < need - 0.005)
        add(
          'contrast',
          selector(el),
          `contrast ${ratio.toFixed(2)}:1, needs ${need}:1 (${size} px): ${quote(node.data)}`,
          need - ratio,
        );
    }
  }

  /**
   * A tray (a list in a panel's frame) that goes on below should look like it: its edge falls on a
   * key's face or between two rows. Through a line of text, or on the foot of a key, it looks cut
   * off. A whole screen or sheet that scrolls is left out: there the words decide where it falls.
   */
  function checkFold(root, lines, add) {
    for (const box of root.querySelectorAll('.panel *')) {
      if (box.scrollHeight <= box.clientHeight + 2 || box.scrollTop > 0) continue;
      if (!/auto|scroll/.test(cs(box).overflowY) || !shown(box)) continue;
      const edge = Math.min(
        box.getBoundingClientRect().top + box.clientTop + box.clientHeight,
        ...clippers(box).map((c) => c.bottom),
      );
      const at = (from, to) => edge > from + 0.75 && edge < to - 0.75;
      // A line past a title's own limit of lines (line-clamp) is there to measure, and never seen.
      const clamped = (l) =>
        clippers(l.el).some(
          (c) => c.el !== box && box.contains(c.el) && l.ink.top > c.bottom - 0.75,
        );
      const line = lines.find(
        (l) =>
          box.contains(l.el) &&
          at(l.rect.top, l.rect.bottom) &&
          at(l.ink.top, l.ink.bottom) &&
          !clamped(l),
      );
      if (line) {
        const { top, bottom } = line.ink;
        const by = Math.min(edge - top, bottom - edge);
        add('fold', selector(box), `its edge runs through a line of text: ${quote(line.text)}`, by);
      }
      for (const key of box.querySelectorAll('.key')) {
        const r = key.getBoundingClientRect();
        // The foot is a shadow; the key's press area (::before) reaches to the end of it.
        const face = r.bottom - px(cs(key).borderBottomWidth);
        const foot = face - px(getComputedStyle(key, '::before').bottom);
        if (!shown(key) || !at(face, foot)) continue;
        const shows = round(edge - face);
        add(
          'fold',
          selector(box),
          `its edge falls on the foot of ${selector(key)}: ${shows} of ${round(foot - face)} px show`,
          foot - edge,
        );
        break;
      }
    }
  }

  /** Off the screen with no way to scroll to it, or under the phone's gesture bar. */
  function checkEdges(root, lines, inset, add) {
    const wide = document.documentElement.clientWidth;
    const tall = window.innerHeight;
    const things = new Map();
    for (const line of lines) things.set(line.el, null);
    for (const el of root.querySelectorAll(`${INTERACTIVE}, img`))
      if (shown(el)) things.set(el, null);
    for (const el of things.keys()) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const clips = clippers(el);
      let { left, right, top, bottom } = r;
      let skip = false;
      for (const box of clips) {
        if (box.x === 'scroll' && box.el.scrollWidth > box.el.clientWidth + 1) skip = true;
        if (box.y === 'scroll') {
          // Scrolled past already (a screen that opened further down, on a phone on its side): where it
          // is when the list is scrolled back to it.
          const back = Math.min(box.el.scrollTop, Math.max(0, box.top - top));
          top += back;
          bottom += back;
          // Where it ends up when its list is scrolled to the end.
          const left = box.el.scrollHeight - box.el.clientHeight - box.el.scrollTop;
          if (left > 0 && back === 0) {
            bottom -= left;
            top = Math.max(0, top - left);
          }
          bottom = Math.min(bottom, box.bottom);
        }
        if (box.x === 'cut') {
          left = Math.max(left, box.left);
          right = Math.min(right, box.right);
        }
        if (box.y === 'cut') {
          top = Math.max(top, box.top);
          bottom = Math.min(bottom, box.bottom);
        }
      }
      if (skip || right <= left || bottom <= top) continue;
      const off = Math.max(-left, right - wide, -top, bottom - tall);
      if (off > 0.75) add('off', selector(el), `${round(off)} px off the screen`, off);
      else if (bottom > tall - inset + 0.75 && bottom - top < tall / 2)
        add(
          'safe',
          selector(el),
          `${round(bottom - (tall - inset))} px under the gesture bar (${inset} px)`,
          bottom - tall + inset,
        );
    }
  }

  /** The screen the address asks for has to be in view when it opens, without any scrolling. */
  function checkOpens(add) {
    const { hash } = location;
    if (!hash || hash === '#/') return;
    const top = [...document.querySelectorAll('.sheet, .saver, .shell .screen, .shell .wide-key')]
      .filter((el) => shown(el) && (!el.matches('.wide-key') || el.ariaPressed === 'true'))
      .map((el) => el.getBoundingClientRect());
    // Two may be open, one over the other: it is enough that one is in view.
    const under = Math.min(
      ...top.map((r) => Math.max(-r.top, r.top + Math.min(r.height, 40) - window.innerHeight)),
    );
    if (under > 0.75)
      add(
        'unseen',
        hash,
        Number.isFinite(under) ? `its top is ${round(under)} px out of view` : 'it is not there',
        under,
      );
  }

  /** The style says that this lies over other things on purpose (it is inherited). */
  const marked = (el) => el !== null && cs(el).getPropertyValue('--may-cover').trim() !== '';

  /** Words with something painted over them. */
  function checkCovered(lines, add) {
    for (const line of lines) {
      const { el, rect } = line;
      let [left, right, top, bottom] = [rect.left, rect.right, rect.top, rect.bottom];
      for (const c of clippers(el)) {
        left = Math.max(left, c.left);
        right = Math.min(right, c.right);
        top = Math.max(top, c.top);
        bottom = Math.min(bottom, c.bottom);
      }
      if (right - left < 4 || bottom - top < rect.height / 2) continue;
      const y = (top + bottom) / 2;
      for (const x of [left + 2, (left + right) / 2, right - 2]) {
        const hit = document.elementFromPoint(x, y);
        if (!hit || hit.contains(el) || el.contains(hit)) continue;
        let up = hit;
        while (up && !up.contains(el) && rgba(cs(up).backgroundColor)[3] < 0.5)
          up = up.parentElement;
        if (!up || up.contains(el)) continue;
        // Scrolled under a heading that stays in its place: it can be scrolled out again.
        if (cs(up).position === 'sticky') continue;
        // Meant to lie over the page, until it is put away (`--may-cover`); its own words are not.
        let over = up;
        while (marked(over.parentElement)) over = over.parentElement;
        if (marked(over) && !over.contains(el)) continue;
        add('covered', selector(el), `${selector(up)} lies over ${quote(line.text)}`, 1);
        break;
      }
    }
  }

  // The same evening as the pretend dashboard's (CLOCK_OFFSET_MS in server.mjs).
  const RealDate = Date;
  const ahead = window.__clockOffset ?? 0;
  window.Date = class extends RealDate {
    constructor(...given) {
      if (given.length) super(...given);
      else super(RealDate.now() + ahead);
    }
    static now() {
      return RealDate.now() + ahead;
    }
  };

  const design = {};
  window.__design = design;

  design.measure = ({ inset = 0, only = null, tap = 40 } = {}) => {
    TAP = tap;
    clipCache = new WeakMap();
    const faults = [];
    const seen = new Map();
    const bench = document.querySelector('.bench');
    const roots = bench
      ? [...bench.querySelectorAll('.bench-state')].map((f) => ({
          root: f.querySelector('.bench-frame'),
          state: f.querySelector('figcaption').firstChild.data,
        }))
      : [{ root: document.body, state: null }];
    for (const { root, state } of roots) {
      const add = (check, sel, text, by) => {
        if (only && !only.includes(check)) return;
        const key = `${check}|${sel}|${state}`;
        const old = seen.get(key);
        if (old) {
          if (by > old.by) Object.assign(old, { text, by });
          return;
        }
        const fault = { check, sel, text, by, state };
        seen.set(key, fault);
        faults.push(fault);
      };
      const lines = linesIn(root);
      checkText(lines, add);
      checkSpill(lines, add);
      checkImages(root, add);
      checkTargets(root, add);
      checkContrast(lines, add);
      if (!bench) {
        checkEdges(root, lines, inset, add);
        checkOpens(add);
        checkCovered(lines, add);
        checkFold(root, lines, add);
      }
    }
    return faults;
  };

  // ---- standing still ----------------------------------------------------------------------

  let changed = performance.now();
  new MutationObserver(() => {
    changed = performance.now();
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });

  design.settle = async (quiet = 90, atMost = 20000) => {
    const until = performance.now() + atMost;
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    await frame();
    await document.fonts.ready;
    for (;;) {
      await frame();
      const now = performance.now();
      // The bench brings its own data and asks nobody.
      const drawn =
        document.querySelector('.bench-state') ||
        (document.querySelector('.shell') && design.answered());
      const running = document
        .getAnimations()
        .some(
          (a) =>
            a.playState === 'running' &&
            a.timeline === document.timeline &&
            a.effect?.getComputedTiming().endTime < 5000,
        );
      const pictures = [...document.images].every((i) => i.complete || i.loading === 'lazy');
      // Never measure the stand-in font: on a busy Mac the real one can come well after the page.
      const fonts = [...document.fonts].map((f) => f.status);
      if (fonts.includes('loading') || !fonts.includes('loaded')) changed = now;
      if (drawn && pictures && !running && now - changed > quiet) break;
      // A page measured half drawn gives faults that are not there, so better no answer at all.
      if (now > until) throw new Error('the page never came to rest');
    }
  };
  /** Settles, then measures in the same breath, so nothing can start in between. */
  design.look = async (options) => {
    await design.settle();
    return design.measure(options);
  };

  // Count the page's own requests, so that it is never measured while it waits for an answer.
  let asking = 0;
  let asked = 0;
  const realFetch = window.fetch;
  window.fetch = async (...call) => {
    asking++;
    asked++;
    try {
      return await realFetch(...call);
    } finally {
      asking--;
      changed = performance.now();
    }
  };
  /** Every question this screen asked the dashboard has its answer. */
  design.answered = () => asked > 0 && asking === 0;
  design.waiting = () => asking > 0 && Boolean(document.querySelector('.shell'));
  /** Resolves `more` ms after `done()` first says yes. */
  design.until = async (done, more) => {
    const end = performance.now() + 20000;
    while (!done()) {
      if (performance.now() > end) throw new Error(`waited 20 s for ${done}`);
      await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((r) => setTimeout(r, more));
  };

  design.fontsAt = Number.POSITIVE_INFINITY;
  document.fonts.addEventListener('loadingdone', () => {
    if (design.fontsAt === Number.POSITIVE_INFINITY) design.fontsAt = performance.now();
  });
  design.shifts = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        for (const s of entry.sources ?? []) {
          const el = s.node instanceof Element ? s.node : s.node?.parentElement;
          if (!el?.isConnected || el.closest('[inert]')) continue;
          design.shifts.push({
            at: Math.round(entry.startTime),
            sel: selector(el),
            from: [s.previousRect.x, s.previousRect.y, s.previousRect.width, s.previousRect.height],
            to: [s.currentRect.x, s.currentRect.y, s.currentRect.width, s.currentRect.height],
          });
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {
    // no such entry in this browser
  }

  /** Things that should stay put: whatever can be pressed, and whatever has an edge or a ground. */
  function fixedThings() {
    const out = [];
    for (const el of document.querySelectorAll('.shell *')) {
      if (!(el instanceof HTMLElement) || !el.offsetParent || el.closest('[inert]')) continue;
      const s = cs(el);
      if (s.display === 'inline') continue;
      if (/(^|;)\s*(width|height|left|top)\s*:/.test(el.getAttribute('style') ?? '')) continue; // its size is data (a progress bar)
      if (
        el.matches(`${INTERACTIVE}, [data-slot], h1, h2, h3, img`) ||
        px(s.borderTopWidth) > 0 ||
        rgba(s.backgroundColor)[3] > 0
      )
        out.push(el);
    }
    return out;
  }
  /** Where an element is by layout alone: a pressed key sinks by transform, which is no move. */
  function place(el) {
    let [x, y] = [0, 0];
    for (let up = el; up; up = up.offsetParent) {
      x += up.offsetLeft;
      y += up.offsetTop;
    }
    return [x, y, el.offsetWidth, el.offsetHeight];
  }

  let marks = new Map();
  design.mark = () => {
    marks = new Map(fixedThings().map((el) => [el, place(el)]));
    return performance.now();
  };
  /** What is not where it was at mark(), outermost first: a box that only rode along is left out. */
  design.moved = () => {
    const moves = new Map();
    for (const [el, was] of marks) {
      if (!el.isConnected || !el.offsetParent) continue;
      const now = place(el);
      const by = now.map((n, i) => n - was[i]);
      if (by.some((n) => Math.abs(n) >= 1)) moves.set(el, { was, now, by });
    }
    const out = [];
    for (const [el, m] of moves) {
      let up = el.parentElement;
      while (up && !moves.has(up)) up = up.parentElement;
      const parent = up && moves.get(up).by;
      const rode = parent && Math.abs(parent[0] - m.by[0]) < 1 && Math.abs(parent[1] - m.by[1]) < 1;
      if (rode && !m.by[2] && !m.by[3]) continue;
      out.push({ sel: selector(el), was: m.was, now: m.now });
    }
    return out;
  };

  /** The size and place of each named part, to compare one state of the house with another. */
  design.parts = (selectors) =>
    selectors.flatMap((sel) => {
      const sizes = [...document.querySelectorAll(sel)]
        .filter((el) => el.offsetParent && !el.closest('[inert]'))
        .map((el) => place(el));
      return sizes.length ? [[sel, sizes]] : [];
    });
})();
