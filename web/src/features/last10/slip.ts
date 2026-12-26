// One piece of paper (#169): it comes out of a key as a slip, and is the Last 10 sheet when it
// lands. This moves it. What it looks like at each moment is film.ts; the sheet itself is React's.
//
//   const slip = new Slip(key, slot, lines); slip.hold()    a finger is on the key
//   slip.drop()                                             it let go early: back into the key
//   slip.send()                                             the hold is done: the sheet is coming
//   slip.land(parts)                                        the sheet is on the page: fly to it
//   slip.home(parts, gone)                                  back into the key, from wherever it is
//
// The browser plays the film (Web Animations on transform and opacity), so it stays smooth while
// React is busy with the list. The only thing done on each frame is to keep the slip's foot on the
// key's top edge while it is in the key, because the key itself goes down and comes up.
import { REDUCED_MOTION_QUERY } from '../../theme';
import {
  ALL,
  BACK,
  type Box,
  draw,
  FLY,
  HOLD,
  homeward,
  OUT,
  PARTS,
  type Part,
  POP,
  picture,
  reel,
  rollSize,
  SHEET_PARTS,
  type Shape,
  shapeOf,
} from './film';

/** The sheet's own elements, as the theme's Sheet draws them. */
export interface SheetParts {
  window: HTMLElement;
  sheet: HTMLElement;
  scrim: HTMLElement;
}

/** How many songs fit on the slip. */
export const SLIP_LINES = 4;
/**
 * First the key goes down, then the paper starts. A tap is mostly over by then, and that keeps it
 * quick: while anything moves by itself, Chrome tells of a lifted finger only with the next frame.
 */
const AFTER_KEY = 90;
/** Even the shortest tap shows this much of the hold: the sliver that says there is paper here. */
const GLIMPSE = 80;
/** Under "reduce motion" the slip is simply there, once the press is longer than a tap. */
const CALM_AFTER = 150;
/** A slip whose sheet never comes goes back into its key. */
const LOST = 1500;

/** False under "reduce motion", and where the browser cannot play a film (and in most tests). */
export function moves(): boolean {
  return (
    typeof Element.prototype.animate === 'function' &&
    !window.matchMedia?.(REDUCED_MOTION_QUERY).matches
  );
}

const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};

const make = (className: string, parent: HTMLElement): HTMLElement => {
  const el = document.createElement('div');
  el.className = className;
  parent.append(el);
  return el;
};

export class Slip {
  readonly from: HTMLElement;
  readonly slot: number | undefined;
  /** held: under a finger. coming: its sheet is on the way. Then the sheet's: open, or leaving. */
  state: 'held' | 'coming' | 'open' | 'leaving' | 'gone' = 'held';

  private readonly layer: HTMLElement;
  /** Holds the paper and the roll, and shifts them when the key moves under its paper. */
  private readonly root: HTMLElement;
  private readonly part: Partial<Record<Part, HTMLElement>> = {};
  private readonly lines: HTMLElement[];
  private parts: SheetParts | null = null;
  private shape: Shape | null = null;
  private films: Animation[] = [];
  private shifting: Animation | null = null;
  private shift = 0;
  private direction: 1 | -1 = 1;
  private begun = 0;
  private frame = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private whenGone: (() => void) | undefined;
  /** The real sheet, kept out of sight, once this paper goes home with a copy of it. */
  private lent: { window: HTMLElement; films: Animation[] } | null = null;
  private wide = 0;

  constructor(
    from: HTMLElement,
    slot: number | undefined,
    lines: string[],
    host: HTMLElement = document.body,
  ) {
    this.from = from;
    this.slot = slot;
    this.layer = make('slip-layer', host);
    this.layer.setAttribute('aria-hidden', 'true');
    this.layer.hidden = true;
    this.root = make('slip-root', this.layer);
    this.part.window = make('slip-window', this.root);
    this.part.slip = make('slip', this.part.window);
    make('slip-head', this.part.slip).textContent = 'Last 10';
    const paper = this.part.slip;
    this.lines = Array.from({ length: SLIP_LINES }, () => make('slip-line', paper));
    this.part.rollInk = make('slip-roll', this.root);
    this.part.rollFace = make('slip-face', this.root);
    this.part.endLeft = make('slip-end', this.root);
    this.part.endRight = make('slip-end', this.root);
    this.write(lines);
    slips.add(this);
  }

  write(lines: string[]): void {
    this.lines.forEach((line, i) => {
      const text = lines[i] ?? '';
      if (line.textContent !== text) line.textContent = text;
    });
  }

  /** A finger is on the key: the slip comes up, and is as far as it goes when the hold is done. */
  hold(): void {
    this.begun = performance.now();
    this.timer = moves()
      ? setTimeout(() => this.start(), AFTER_KEY)
      : setTimeout(() => this.freeze(0), CALM_AFTER);
  }

  private start(): void {
    this.frame = requestAnimationFrame(() => {
      const old = this.other();
      // The sheet is still on its way into this key: that paper is this one.
      if (old?.parts) return this.start();
      // Pressed again while its slip was falling back: it comes up from where it was.
      const at = old?.at ?? -HOLD;
      old?.end();
      this.measure(HOLD);
      this.play(at);
      const left = HOLD - (performance.now() - this.begun);
      this.run(at + HOLD, Math.max(1, Math.min(2, -at / Math.max(1, left))));
      this.watch();
    });
  }

  /** The key let go too early. `glimpse`: it was a tap, which still gets to see the sliver. */
  drop(glimpse = false): void {
    if (this.state !== 'held') return;
    this.state = 'leaving';
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    const held = performance.now() - this.begun;
    const out = this.films.length > 0;
    if (glimpse && moves() && (out || !this.other()?.parts)) {
      if (!out)
        this.start(); // on the next frame: the tap itself goes first
      else this.watch();
      const seen = out ? held - AFTER_KEY : 0;
      this.timer = setTimeout(() => this.fall(held), Math.max(0, GLIMPSE - seen));
    } else this.fall(held);
  }

  private fall(held: number): void {
    // The further out it is, the more it falls.
    if (!this.films.length) this.end();
    else this.turn(-1, 1 + 0.9 * Math.min(1, held / HOLD));
  }

  /** The sheet is coming. From a hold the slip is out already; from a press it pops up now. */
  send(): void {
    if (this.state !== 'held') return;
    this.state = 'coming';
    clearTimeout(this.timer);
    for (const slip of slips) if (slip.from !== this.from) slip.goAlone();
    if (moves() && !this.begun && !this.other()) this.pop();
    coming = this;
    this.timer = setTimeout(() => {
      if (coming === this) coming = null;
      if (this.films.length) {
        this.state = 'leaving';
        this.turn(-1);
      } else this.end();
    }, LOST);
  }

  /** The sheet is on the page, not seen yet. False when there is no motion: it is simply there. */
  land(parts: SheetParts): boolean {
    clearTimeout(this.timer);
    this.state = 'open';
    if (!moves()) {
      this.end();
      return false;
    }
    // It waited for another paper to be back in its key.
    if (this.at === null) this.pop();
    const at = this.at ?? -POP;
    this.parts = parts;
    this.shape = { ...(this.shape ?? this.measure(POP)), to: this.target(parts) };
    this.play(at);
    return true;
  }

  /** The list came while the paper is under way, and the sheet may have another height now. */
  refit(): void {
    if (!this.parts || !this.shape?.to || !this.films.length) return;
    const to = this.target(this.parts);
    if (Math.abs(to.height - this.shape.to.height) < 0.5) return;
    this.shape = { ...this.shape, to };
    this.play(this.at ?? ALL);
  }

  /** Back into the key. False when there is no motion or no key to go to: the sheet just goes. */
  home(parts: SheetParts, gone: () => void): boolean {
    if (!moves() || !inReach(this.from)) {
      this.end();
      return false;
    }
    this.state = 'leaving';
    this.parts = parts;
    this.whenGone = gone;
    const at = this.films.length ? (this.at ?? ALL) : ALL;
    if (at < OUT + FLY && this.shape) {
      this.turn(-1);
      return true;
    }
    // The slip is all on the roll, so nobody sees it move to where its key is now.
    this.direction = -1;
    const shape = this.measure(HOLD);
    this.shape = homeward({ ...shape, to: this.target(parts) });
    this.play(at);
    this.watch();
    return true;
  }

  /** It was on its way home, and is wanted again: round it turns, from where it is. */
  back(): void {
    this.state = 'open';
    this.whenGone = undefined;
    this.turn(1);
  }

  /** This paper goes home with a copy of the sheet: the sheet itself is another paper's now. */
  get parted(): boolean {
    return this.lent !== null;
  }

  /** Another paper is about to need the sheet, and this one is still on its way home with it. */
  private goAlone(): void {
    const { parts, shape } = this;
    const [first] = this.films;
    if (this.state !== 'leaving' || !parts || !shape || !first || this.lent) return;
    const scrim = parts.scrim.cloneNode() as HTMLElement;
    const pane = parts.window.cloneNode(true) as HTMLElement;
    const sheet = pane.querySelector<HTMLElement>('.sheet');
    if (!sheet) return;
    for (const el of [scrim, pane]) el.style.zIndex = '0'; // under the roll, in this layer
    // The shell's own box round them, without the box: on a wide window its rules lay the sheet in
    // the column, and out here they would no longer reach it.
    const shell = parts.window.closest('.shell')?.cloneNode() as HTMLElement | undefined;
    if (shell) shell.style.display = 'contents';
    // Its songs are there already: they do not arrive again.
    for (const list of pane.querySelectorAll<HTMLElement>('.last10-list'))
      list.dataset.written = '';
    if (shell) {
      shell.append(scrim, pane);
      this.root.before(shell);
    } else this.root.before(scrim, pane);
    const body = pane.querySelector('.sheet-body');
    if (body) body.scrollTop = parts.sheet.querySelector('.sheet-body')?.scrollTop ?? 0;

    const real = this.films.splice(PARTS.length);
    const copies = { sheetWindow: pane, sheet, scrim };
    const { length, parts: films } = reel(shape);
    for (const name of SHEET_PARTS) {
      const film = copies[name].animate(films[name] ?? [], { duration: length, fill: 'both' });
      film.playbackRate = first.playbackRate;
      film.currentTime = first.currentTime;
      this.films.push(film);
    }
    // The first picture of the film: all of it behind the edge, and nothing dimmed.
    for (const film of real) {
      film.pause();
      film.currentTime = 0;
    }
    this.lent = { window: parts.window, films: real };
    this.parts = { window: pane, sheet, scrim };
  }

  /** The real sheet is free for another paper. This one goes on by itself. */
  release(): void {
    this.whenGone = undefined;
    this.giveBack();
  }

  private giveBack(): void {
    for (const film of this.lent?.films ?? []) film.cancel();
    if (this.lent) delete this.lent.window.dataset.moving;
    this.lent = null;
  }

  /** The paper is still a slip or a roll: what is written on the sheet now, nobody sees arrive. */
  get rolled(): boolean {
    const at = this.at;
    return this.state === 'coming' || (this.state === 'open' && at !== null && at < OUT + FLY);
  }

  /** Stand still at `v` (the bench, and "reduce motion"). */
  freeze(v: number, parts?: SheetParts): void {
    const shape = this.measure(HOLD);
    if (parts) {
      this.parts = parts;
      this.shape = { ...shape, to: this.target(parts) };
      parts.window.dataset.moving = '';
    }
    this.dress();
    const one = draw(this.shape ?? shape, v);
    for (const [name, el] of this.moving()) Object.assign(el.style, one[name]);
  }

  /** Off the page, from wherever it is. `quiet`: another paper takes its sheet over. */
  end(quiet = false): void {
    if (this.state === 'gone') return;
    if (quiet) this.whenGone = undefined;
    this.state = 'gone';
    this.rest();
    this.giveBack();
    this.layer.remove();
    slips.delete(this);
    if (coming === this) coming = null;
    this.whenGone?.();
  }

  // ---- inside -----------------------------------------------------------------------------

  /** Where the film is, in ms from the end of the hold. Null when none is playing. */
  private get at(): number | null {
    const film = this.films[0];
    if (!film || !this.shape) return null;
    return Number(film.currentTime ?? 0) - this.shape.rise;
  }

  /** A paper that is on its way back into the same key. There is only ever one to be seen. */
  private other(): Slip | undefined {
    return [...slips].find((s) => s !== this && s.from === this.from && s.state === 'leaving');
  }

  private pop(): void {
    this.measure(POP);
    this.play(-POP);
    this.watch();
  }

  /** The edge the paper comes out from behind: the key's top now, or the tray's if that is lower. */
  private foot(origin: number): number {
    const tray = this.from.closest('.keys-grid');
    const top = this.from.getBoundingClientRect().top;
    return Math.max(top, tray ? tray.getBoundingClientRect().top : top) - origin;
  }

  private measure(rise: number): Shape {
    this.layer.hidden = false;
    const page = boxOf(this.layer);
    const key = boxOf(this.from);
    key.left -= page.left;
    this.wide = window.innerWidth;
    this.move(0);
    this.shape = shapeOf(key, this.foot(page.top), page.width, rise, null);
    return this.shape;
  }

  /** The sheet's box as it lies at rest, whatever the film is doing to it. */
  private target({ window: pane, sheet }: SheetParts): Box {
    const page = boxOf(this.layer);
    const style = getComputedStyle(pane);
    // offsetTop leaves the transform out; the rest of a fixed box is not moved by the film.
    const { left, width } = boxOf(pane);
    return {
      left: left - page.left,
      top: Number.parseFloat(style.top) || 0,
      width,
      height: sheet.offsetHeight,
    };
  }

  private moving(): [Part, HTMLElement][] {
    const own = PARTS.map((name) => [name, this.part[name]] as [Part, HTMLElement]);
    if (!this.parts) return own;
    const { window: sheetWindow, sheet, scrim } = this.parts;
    const theirs = { sheetWindow, sheet, scrim };
    return [...own, ...SHEET_PARTS.map((name) => [name, theirs[name]] as [Part, HTMLElement])];
  }

  /** Sizes, which stay as they are for the whole film. */
  private dress(): void {
    const { shape, part } = this;
    if (!shape) return;
    const roll = rollSize(shape);
    const size = (name: Part, width: number, height: number) => {
      const el = part[name];
      if (el) Object.assign(el.style, { width: `${width}px`, height: `${height}px` });
    };
    size('window', shape.width, shape.feed);
    size('slip', shape.width, shape.feed);
    size('rollInk', roll.width, roll.thick);
    size('rollFace', roll.width, roll.face);
    size('endLeft', roll.end, roll.thick);
    size('endRight', roll.end, roll.thick);
  }

  /** Gives the browser the film and starts it at `v`, all of its parts on one clock. */
  private play(v: number): void {
    const { shape } = this;
    if (!shape) return;
    this.dress();
    const { length, parts } = reel(shape);
    const before = this.films;
    this.films = this.moving().flatMap(([name, el]) => {
      const film = parts[name];
      return film ? el.animate(film, { duration: length, fill: 'both' }) : [];
    });
    for (const old of before) old.cancel();
    if (this.parts) this.parts.window.dataset.moving = '';
    this.run(Math.max(0, Math.min(length, v + shape.rise)), this.direction > 0 ? 1 : BACK);
  }

  private run(time: number, speed: number): void {
    const [first] = this.films;
    for (const film of this.films) {
      film.playbackRate = this.direction * speed;
      film.currentTime = time;
    }
    if (first) first.onfinish = () => this.finished();
  }

  private turn(direction: 1 | -1, speed = direction > 0 ? 1 : BACK): void {
    const time = Number(this.films[0]?.currentTime ?? 0);
    this.direction = direction;
    this.run(time, speed);
    const { shape } = this;
    const v = this.at ?? 0;
    // In the air: the paper leans over to where its key is now, or back to its own path.
    if (shape && v > OUT && v < OUT + FLY) {
      const key = this.foot(boxOf(this.layer).top) - shape.foot;
      if (direction < 0) this.lean(key, (v - OUT) / speed);
      else this.lean(0, OUT + FLY - v);
    }
    this.watch();
  }

  private finished(): void {
    if (this.direction < 0) this.end();
    // Out of the key as far as it goes, waiting for its sheet: only the sheet's own film can end.
    else if (this.shape?.to) this.rest();
  }

  /** The sheet lies there as an ordinary piece of the page: nothing of the film is left on it. */
  private rest(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
    for (const film of this.films) film.cancel();
    this.films = [];
    this.layer.hidden = true;
    if (this.parts) delete this.parts.window.dataset.moving;
  }

  private move(y: number): void {
    this.shifting?.cancel();
    this.shifting = null;
    this.shift = y;
    this.root.style.transform = y ? `translateY(${y}px)` : '';
  }

  private lean(to: number, time: number): void {
    const y = this.shifting
      ? new DOMMatrixReadOnly(getComputedStyle(this.root).transform).m42
      : this.shift;
    this.move(to);
    if (Math.abs(y - to) < 0.1) return;
    this.shifting = this.root.animate(
      [{ transform: `translateY(${y}px)` }, { transform: `translateY(${to}px)` }],
      { duration: Math.max(1, time), easing: 'ease-in-out' },
    );
  }

  /** While the paper is in the key its foot stays on the key's edge, up or down. */
  private watch(): void {
    cancelAnimationFrame(this.frame);
    let inKey = (this.at ?? 0) <= OUT;
    const look = () => {
      const { shape } = this;
      const v = this.at;
      if (!shape || v === null) return;
      if (window.innerWidth !== this.wide) return this.skip();
      if (v <= OUT) {
        const y = this.foot(boxOf(this.layer).top) - shape.foot;
        if (this.shifting || Math.abs(y - this.shift) > 0.05) this.move(y);
        inKey = true;
      } else if (inKey) {
        inKey = false;
        if (this.direction > 0) this.lean(0, OUT + FLY - v);
      }
      this.frame = requestAnimationFrame(look);
    };
    this.frame = requestAnimationFrame(look);
  }

  /** The page got another width under way (the phone was turned): no path is right any more. */
  private skip(): void {
    if (this.state === 'open') this.rest();
    else if (this.state !== 'coming') this.end();
  }

  /** The picture now, for tests. */
  get picture() {
    return this.shape && this.at !== null ? picture(this.shape, this.at) : null;
  }
}

/** Every slip on the page. */
export const slips = new Set<Slip>();
/** The slip whose sheet is about to be drawn. */
let coming: Slip | null = null;

export function takeComing(): Slip | null {
  const slip = coming;
  coming = null;
  return slip;
}

/** Can the paper go back into this? It has to be on the page, and in view. */
export function inReach(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const box = el.getBoundingClientRect();
  if (!box.width || box.bottom <= 0 || box.top >= window.innerHeight) return false;
  const tray = el.closest('.keys-grid')?.getBoundingClientRect();
  if (!tray) return true;
  // Sideways too: a phone on its side has the keys in one row that slides.
  const across = box.right > tray.left && box.left < tray.right;
  return across && box.bottom > tray.top && box.top < tray.bottom;
}
