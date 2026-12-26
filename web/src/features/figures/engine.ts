// The figures' stage: a layer over the page. It looks at the deck as it is drawn (the tray, the keys,
// the strip) and changes nothing in it. Whenever the deck moves under them they go, and come back
// when it is still.
import type { Actor } from './actor';
import { asker, LOITERERS, loiterer, sitter } from './cast';
import { ledges, wholeKeys } from './ledges';
import { askedToday, noteAsked, played } from './memory';

/** The asker comes once the page has been up this long. */
const ASK_AFTER_MS = 8000;
/** And gives up after this long. */
const ASK_FOR_MS = 45_000;
/** How long the deck must be still before they come back. */
const SETTLE_MS = 700;

/** The station asked about, if one is being asked: it outlasts a scroll, which takes them all off. */
let asking: { name: string; until: number } | null = null;

/** As if the page had just opened (tests). */
export function forgetAsking(): void {
  asking = null;
}

const LIVE = '.stkey[data-playing="true"], .stkey[data-tuning="true"]';
/** A cover taped over the page, the paper of Last 10 out of its key or in flight, or "Try again". */
const IN_THE_WAY = '.taped, .slip-layer, .player-gone';

export interface StageOptions {
  /** Reduce motion: they stand and sit, and nothing moves. */
  still: boolean;
  askAfterMs?: number;
}

export function stage(layer: HTMLElement, options: StageOptions): () => void {
  const { still, askAfterMs = ASK_AFTER_MS } = options;
  const deck = () => document.querySelector('.shell-deck');
  const tray = () => document.querySelector('.keys-grid');
  const strip = () => document.querySelector('.shell-strip .strip');
  const live = () => document.querySelector(LIVE) !== null;
  const song = () => document.querySelector('[data-slot="strip-announce"]')?.textContent ?? '';
  const born = Date.now();
  let actors: Actor[] = [];
  let asked: { who: Actor; key: HTMLElement } | null = null;
  let comeBack: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  let sizes = '';

  const shape = () =>
    [tray(), strip(), deck()].map((el) => el && `${el.clientWidth}x${el.clientHeight}`).join();

  const clear = () => {
    clearTimeout(comeBack);
    for (const who of actors) who.remove();
    actors = [];
    asked = null;
  };

  const keyFor = (name: string) => {
    const grid = tray();
    return grid
      ? (wholeKeys(grid).find((k) => k.getAttribute('aria-label')?.startsWith(`${name},`)) ?? null)
      : null;
  };

  /** A station on show that could be asked about now. */
  const unheard = () => {
    const grid = tray();
    if (!grid) return null;
    const heard = played();
    const keys = wholeKeys(grid).filter((key) => {
      const name = nameOf(key);
      return (
        key.dataset.playing !== 'true' &&
        key.dataset.tuning !== 'true' &&
        key.getAttribute('aria-disabled') !== 'true' &&
        name !== null &&
        !heard.has(name)
      );
    });
    return keys[Math.floor(Math.random() * keys.length)] ?? null;
  };

  const ask = () => {
    if (asked || Date.now() - born < askAfterMs || !live()) return;
    if (asking && Date.now() > asking.until) asking = null;
    let key = asking ? keyFor(asking.name) : null;
    if (!asking) {
      if (askedToday()) return;
      key = unheard();
      const name = key && nameOf(key);
      if (!name) return;
      noteAsked();
      asking = { name, until: Date.now() + ASK_FOR_MS };
    }
    if (!key) return;
    const who = asker(layer, key, still);
    asked = { who, key };
    actors.push(who);
  };

  const build = () => {
    clear();
    const grid = tray();
    if (!grid || document.hidden) return;
    sizes = shape();
    const bar = strip();
    const rows = ledges(grid, bar, asking ? keyFor(asking.name) : null);
    for (let i = 0; i < LOITERERS; i++) {
      const who = loiterer(layer, rows, i, live, still);
      if (who) actors.push(who);
    }
    // The strip is folded when nothing plays, and has no room to sit on.
    if (bar && live() && bar.getBoundingClientRect().height > 60) {
      actors.push(sitter(layer, bar, song, still));
    }
    ask();
  };

  const soon = (ms = SETTLE_MS) => {
    clearTimeout(comeBack);
    comeBack = setTimeout(build, ms);
  };
  const again = () => {
    clear();
    soon();
  };

  // A few times a second: is something in the way, has the deck changed shape, has the asker's time come.
  const look = setInterval(() => {
    const away = pressed || document.querySelector(IN_THE_WAY) !== null;
    layer.toggleAttribute('data-away', away);
    if (away || document.hidden) return;
    if (shape() !== sizes) {
      sizes = shape();
      again();
      return;
    }
    if (actors.length === 0) return;
    // The strip opened or folded without changing the sizes above, or the sound started or stopped.
    const seated = actors.some((a) => a.el.dataset.role === 'sitter');
    const room = (strip()?.getBoundingClientRect().height ?? 0) > 60;
    if (seated !== (live() && room)) return again();
    if (!asked) return ask();
    const { who, key } = asked;
    const taken = key.dataset.playing === 'true' || key.dataset.tuning === 'true';
    if (taken || (asking && Date.now() > asking.until)) {
      asking = null;
      asked = null;
      // Its key is down now: it goes from where the top of the key has come to.
      who.put({ x: who.at.x, y: key.getBoundingClientRect().top + 2 });
      who.halt();
      who.leave();
    }
  }, 250);

  // A finger on a station key: the paper of its last songs may come out right where they walk.
  let lift: ReturnType<typeof setTimeout> | undefined;
  const down = (event: Event) => {
    if (!(event.target as Element).closest?.('.stkey')) return;
    clearTimeout(lift);
    pressed = true;
    layer.toggleAttribute('data-away', true);
  };
  const up = () => {
    if (!pressed) return;
    clearTimeout(lift);
    lift = setTimeout(() => {
      pressed = false;
      layer.toggleAttribute('data-away', false);
    }, SETTLE_MS);
  };
  const scrolled = (event: Event) => {
    if ((event.target as Element).classList?.contains('keys-grid')) again();
  };
  const seen = () => (document.hidden ? clear() : soon());

  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('scroll', scrolled, true);
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('resize', again);
  soon();

  return () => {
    clearInterval(look);
    clearTimeout(lift);
    clear();
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointercancel', up, true);
    document.removeEventListener('scroll', scrolled, true);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('resize', again);
  };
}

/** A key's station, from the name a screen reader hears ("WKCR 89.9, New York. ..."). */
function nameOf(key: Element): string | null {
  return key.getAttribute('aria-label')?.split(',')[0] ?? null;
}
