// "Also on air": what the other stations are playing. It crawls; under "reduce motion" it shows one
// station at a time and steps to the next.
import { useEffect, useState } from 'react';
import type { TickerItem } from './words';

/** How long each station stays when the ticker steps. */
export const STEP_MS = 6000;
/** The crawl's pace: about 80 seconds for seventeen stations, as drawn. */
const SECONDS_EACH = 4.7;

function Entry({ item }: { item: TickerItem }) {
  return (
    <>
      <b>{item.name}</b> {item.line}
    </>
  );
}

function Stepping({ items }: { items: readonly TickerItem[] }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => s + 1), STEP_MS);
    return () => clearInterval(timer);
  }, []);
  const item = items[step % items.length];
  return <p className="saver-step">{item ? <Entry item={item} /> : null}</p>;
}

export function Ticker({ items, still }: { items: readonly TickerItem[]; still: boolean }) {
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
    <section className="saver-ticker" aria-label="What the other stations are playing">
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
