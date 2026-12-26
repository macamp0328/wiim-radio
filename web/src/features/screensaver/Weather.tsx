// Leaves, snow, petals or fireflies, going by for as long as a station plays or is tuned in. The way the old games did it:
// a few sheets one before the other, the near ones larger and faster, each turning round in a time of its
// own. No two bits fall in the same time, and every time is a prime number of seconds, so they do not line up again
// in any time that matters: the seven in the middle sheet alone need over a hundred years (Weather.test.ts does the sum). Nothing is thrown by chance and nothing runs in script; the
// browser moves it all without drawing it again, which a TV can keep up for days.
import { type CSSProperties, useLayoutEffect, useRef } from 'react';
import { driftOf, type Sky } from './sky';

/** Seconds from the top to the bottom, far to near: no two alike, and all of them prime. */
const FALLS = [
  [59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103],
  [29, 31, 37, 41, 43, 47, 53],
  [13, 17, 19, 23],
] as const;
/** One swing to the side and back, and one coming and going: a spell of many, a spell of few. */
const SWINGS = [7, 11, 13, 17, 19] as const;
const SPELLS = [107, 109, 113, 127, 131, 137, 139] as const;

/** Evenly apart, and never in a row: the golden section. */
const spread = (n: number, step = 0.618) => Math.round(((n * step + 0.21) % 1) * 1000) / 1000;

/** Each with its own clock, all of them already running when the screen opens. */
export const BITS = FALLS.flatMap((falls, sheet) =>
  falls.map((fall, i) => {
    const n = sheet * 11 + i;
    return {
      sheet,
      fall,
      swing: SWINGS[n % SWINGS.length] as number,
      spell: SPELLS[n % SPELLS.length] as number,
      x: spread(n),
      from: spread(n, 0.414),
    };
  }),
);

/**
 * The sunburst belongs to the map's own box, and this has to lie on it with everything else in front. So it
 * is in that box too, and laid out over the whole window from there.
 */
function useWindowOf() {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const mine = el.current;
    const stage = mine?.parentElement;
    const all = stage?.closest<HTMLElement>('.saver-drift');
    if (!mine || !stage || !all) return;
    const lay = () => {
      Object.assign(mine.style, {
        left: `${-stage.offsetLeft}px`,
        top: `${-stage.offsetTop}px`,
        width: `${all.clientWidth}px`,
        height: `${all.clientHeight}px`,
      });
    };
    lay();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(lay);
    watcher.observe(stage);
    watcher.observe(all);
    return () => watcher.disconnect();
  }, []);
  return el;
}

/** In front of the sunburst, behind everything else. */
export function Weather({ sky }: { sky: Sky }) {
  const el = useWindowOf();
  return (
    <div ref={el} className="saver-weather" data-kind={driftOf(sky)} aria-hidden="true">
      {FALLS.map((falls, sheet) => (
        <div className="saver-sheet" data-sheet={sheet} key={falls[0]}>
          {BITS.filter((bit) => bit.sheet === sheet).map((bit) => (
            <i
              key={bit.fall}
              style={
                {
                  '--bit-x': bit.x,
                  '--bit-fall': `${bit.fall}s`,
                  '--bit-swing': `${bit.swing}s`,
                  '--bit-spell': `${bit.spell}s`,
                  '--bit-from': -bit.from,
                } as CSSProperties
              }
            >
              <b />
            </i>
          ))}
        </div>
      ))}
    </div>
  );
}
