// The words and colours of the screensaver: what the ticker says, and the colours a station's hue
// gives its rings and sunburst (screen H, docs/design/source/phone.dc.html).
import type { StationRow } from '../../api';
import { shortName } from '../keys/what';

export interface TickerItem {
  slot: number;
  name: string;
  line: string;
}

/**
 * What every other station has on. A station with no song to say (a feed that is down, or late and
 * so perhaps old) is left out.
 */
export function tickerItems(stations: readonly StationRow[], skip: number | null): TickerItem[] {
  return stations.flatMap((st) => {
    if (st.slot === skip || !st.title || st.note || st.stale) return [];
    const artist = st.kind === 'programme' ? '' : st.artist;
    return [
      {
        slot: st.slot,
        name: shortName(st.name),
        line: artist ? `${st.title}, ${artist}` : st.title,
      },
    ];
  });
}

/**
 * The four colours of the rings and the tint of the sunburst, made from the station's hue. With no
 * station (stopped, or one with no look) there are only the sunburst's plain tan and a tan shadow.
 */
export function ringStyle(hue: number | null): Record<`--saver-${string}`, string> {
  if (hue === null) {
    return { '--saver-tint': '#e7d7b4', '--saver-c0': '#e7d7b4', '--saver-c2': '#d9c79f' };
  }
  const at = (turn: number) => Math.round((((hue + turn) % 360) + 360) % 360);
  return {
    '--saver-tint': `oklch(0.9 0.07 ${at(0)})`,
    '--saver-c0': `oklch(0.86 0.13 ${at(0)})`,
    '--saver-c1': `oklch(0.94 0.06 ${at(40)})`,
    '--saver-c2': `oklch(0.8 0.14 ${at(150)})`,
    '--saver-c3': `oklch(0.9 0.1 ${at(-40)})`,
  };
}

/** A long title is set smaller, so it still fits in two or three lines. */
export function titleSize(title: string): 'short' | 'long' | 'longer' | 'longest' {
  if (title.length > 60) return 'longest';
  if (title.length > 40) return 'longer';
  return title.length > 17 ? 'long' : 'short';
}
