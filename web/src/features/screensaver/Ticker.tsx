// "Also on air": what the other stations are playing. It crawls; under "reduce motion" it shows one
// station at a time and steps to the next. A tap tunes to the station whose words are under the
// finger. The words move, so the whole bar is the target: the words hold still while it is held
// down, and a tap between them (or on the label) takes the nearest.
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import type { TickerItem } from './words';

/** How long each station stays when the ticker steps. */
export const STEP_MS = 6000;
/** The crawl's pace: about 80 seconds for seventeen stations, as drawn. */
const SECONDS_EACH = 4.7;
/** The crawl fades its words out over this much at each end (screensaver.css). */
const FADE = 14;

/**
 * One station's words. Out of the Tab order: a keyboard tunes from the faces on the map, which
 * stand still. A screen reader can still press it.
 */
function Entry({ item }: { item: TickerItem }) {
  return (
    <button
      type="button"
      className="saver-entry"
      tabIndex={-1}
      data-also={item.slot}
      aria-label={`Hear ${item.name}: ${item.line}`}
    >
      <span>
        <b>{item.name}</b> {item.line}
      </span>
    </button>
  );
}

/**
 * The station of the words at, or nearest to, a point across the bar. Only words that can be seen
 * count: the crawl cuts off those gone by or still to come, though their boxes can be measured.
 */
function slotAt(bar: Element, target: EventTarget, x: number): number | null {
  let entry = (target as Element).closest<HTMLElement>('[data-also]');
  if (!entry) {
    const view = (bar.querySelector('.saver-crawl') ?? bar).getBoundingClientRect();
    let nearest = Number.POSITIVE_INFINITY;
    for (const each of bar.querySelectorAll<HTMLElement>('[data-also]')) {
      const box = each.getBoundingClientRect();
      const left = Math.max(box.left, view.left);
      const right = Math.min(box.right, view.right);
      if (right - left <= FADE) continue;
      const away = Math.max(left - x, x - right, 0);
      if (away < nearest) {
        nearest = away;
        entry = each;
      }
    }
  }
  return entry ? Number(entry.dataset.also) : null;
}

function Stepping({ items }: { items: readonly TickerItem[] }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => s + 1), STEP_MS);
    return () => clearInterval(timer);
  }, []);
  const item = items[step % items.length];
  return <div className="saver-step">{item ? <Entry item={item} /> : null}</div>;
}

export interface TickerProps {
  items: readonly TickerItem[];
  still: boolean;
  onTune: (slot: number) => void;
}

export function Ticker({ items, still, onTune }: TickerProps) {
  /** Whose words were under the finger as it went down: they may have moved on by the time it lifts. */
  const under = useRef<number | null>(null);
  if (!items.length) return null;

  const list = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined}>
      {items.map((item) => (
        <li key={item.slot}>
          <Entry item={item} />
        </li>
      ))}
    </ul>
  );
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the words inside are buttons, so keys click too
    <section
      className="saver-ticker"
      aria-label="What the other stations are playing"
      onPointerDown={(event: PointerEvent) => {
        under.current = slotAt(event.currentTarget, event.target, event.clientX);
      }}
      onClick={(event: MouseEvent) => {
        // A click from a key or a screen reader has no finger behind it.
        const held = event.detail ? under.current : null;
        under.current = null;
        const slot = held ?? slotAt(event.currentTarget, event.target, event.clientX);
        if (slot !== null) onTune(slot);
      }}
    >
      <span className="saver-also">Also on air</span>
      <div className="saver-crawl">
        {still ? (
          <Stepping items={items} />
        ) : (
          // The list twice over, sliding by half its width, so the crawl has no seam.
          <div
            className="saver-run"
            style={{ animationDuration: `${items.length * SECONDS_EACH}s` }}
          >
            {list(false)}
            {list(true)}
          </div>
        )}
      </div>
    </section>
  );
}
