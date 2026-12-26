// One figure on the layer. It moves by transform and opacity alone, and its timers are its own, so
// that taking it away ends whatever it was doing.
import { figure, type Pose } from './draw';

export interface Point {
  x: number;
  y: number;
}

export const place = (p: Point) => `translate(${p.x}px,${p.y}px)`;

export class Actor {
  readonly el = document.createElement('div');
  private readonly follow = document.createElement('div');
  private readonly body = document.createElement('div');
  private readonly clip = document.createElement('div');
  private readonly shadow = document.createElement('div');
  private timers: ReturnType<typeof setTimeout>[] = [];
  private gone = false;
  at: Point;

  constructor(
    layer: HTMLElement,
    at: Point,
    private readonly size: number,
    readonly still: boolean,
  ) {
    this.at = at;
    this.el.className = 'fig';
    this.follow.className = 'fig-follow';
    this.shadow.className = 'fig-shadow';
    this.clip.className = 'fig-clip';
    this.body.className = 'fig-body';
    this.body.innerHTML = figure();
    // The size is the drawing's and the movement the box's: a browser cannot run an animation of
    // `transform` by itself on an element that has a `scale` of its own too.
    this.drawing.style.scale = String(size);
    this.clip.append(this.body);
    this.follow.append(this.shadow, this.clip);
    this.el.append(this.follow);
    this.open(true);
    this.pose('stand');
    this.put(at);
    layer.append(this.el);
  }

  later(ms: number, then: () => void) {
    if (!this.gone) this.timers.push(setTimeout(then, ms));
  }

  every(ms: number, then: () => void) {
    if (!this.gone) this.timers.push(setInterval(then, ms));
  }

  /** Forget what was planned, and stay. */
  halt() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    for (const animation of this.el.getAnimations?.({ subtree: true }) ?? []) animation.cancel();
  }

  remove() {
    this.halt();
    this.gone = true;
    this.el.remove();
  }

  put(at: Point) {
    this.at = at;
    this.el.style.transform = place(at);
  }

  pose(name: Pose) {
    this.el.dataset.pose = name;
    for (const g of this.body.querySelectorAll<SVGGElement>('g[data-pose]')) {
      g.style.opacity = g.dataset.pose === name ? '1' : '0';
    }
  }

  /** Sits down where it stands: a little lower, so that the feet hang over the edge. */
  sit(down: boolean) {
    this.follow.style.transform = down ? `translateY(${Math.round(10 * this.size)}px)` : '';
    this.pose(down ? 'sit' : 'stand');
  }

  private get drawing() {
    return this.body.firstElementChild as SVGElement;
  }

  face(x: number) {
    this.drawing.style.scale = `${x < this.at.x ? -this.size : this.size} ${this.size}`;
  }

  /** Open: the whole figure shows. Shut: what is below its feet is behind the key. */
  private open(open: boolean) {
    this.clip.toggleAttribute('data-open', open);
  }

  private move(el: Element, frames: Keyframe[], ms: number, extra: KeyframeAnimationOptions = {}) {
    if (this.still || !el.animate) return null;
    return el.animate(frames, { duration: ms, easing: 'ease-in-out', ...extra });
  }

  /** Travels through `frames` to `to`, then does `then`. A figure taken away stops there. */
  travel(to: Point, frames: Keyframe[], ms: number, then: () => void) {
    const animation = this.move(this.el, frames, ms, { easing: 'linear', fill: 'forwards' });
    const done = () => {
      if (this.gone || !this.el.isConnected) return;
      this.put(to);
      animation?.cancel();
      then();
    };
    if (animation) animation.onfinish = done;
    else this.later(ms, done);
  }

  jump(high: number) {
    this.pose('crouch');
    this.later(150, () => {
      this.pose('up');
      const up = { transform: `translateY(${-high}px)`, offset: 0.5, easing: 'ease-in' };
      const down = { transform: 'translateY(0)' };
      this.move(this.body, [down, up, down], 440, { easing: 'ease-out' });
      const small = { transform: 'scale(.45)', opacity: 0.16, offset: 0.5 };
      this.move(this.shadow, [{ transform: 'scale(1)' }, small, { transform: 'scale(1)' }], 440);
    });
    this.later(590, () => this.pose('crouch'));
    this.later(760, () => this.pose('stand'));
  }

  hop(times: number) {
    const rest = { transform: 'translateY(0)' };
    this.move(this.body, [rest, { transform: 'translateY(-4px)' }, rest], 300, {
      iterations: times,
    });
  }

  climbIn() {
    if (this.still) return;
    this.open(false);
    const low = { transform: 'translateY(28px)' };
    const frames = [
      { transform: 'translateY(40px)' },
      { ...low, offset: 0.35 },
      { ...low, offset: 0.65 },
      { transform: 'translateY(0)' },
    ];
    this.move(this.body, frames, 900);
    this.move(this.shadow, [{ opacity: 0 }, { opacity: 0, offset: 0.65 }, {}], 900);
    this.later(950, () => this.open(true));
  }

  /** Waves, and ducks behind what it stands on. */
  leave() {
    // Nothing to tap on its way out: a tap would halt the leaving and keep it for good.
    this.el.querySelector('.fig-hit')?.remove();
    this.pose('wave');
    this.later(500, () => {
      this.open(false);
      this.shadow.style.opacity = '0';
      const down = [{ transform: 'translateY(0)' }, { transform: 'translateY(48px)' }];
      const animation = this.move(this.body, down, 420, { fill: 'forwards' });
      if (animation) animation.onfinish = () => this.remove();
      else this.remove();
    });
  }
}
