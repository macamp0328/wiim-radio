// The words and colours of the screensaver: who is behind the song, what the ticker says, and the
// colours a station's hue gives its rings and sunburst (screen H, docs/design/source/phone.dc.html).
import { isSong, type Show, type StationRow } from '../../api';
import { shortName } from '../keys/what';
import { endLabel } from '../strip/words';

export interface Behind {
  /** The person choosing the music, when the schedule names one. */
  who: string;
  /** The show on now, and when it ends. */
  show: string;
  /** What comes next, and when. */
  next: string;
}

/** "Jr." after a comma is part of one name, not a second person. */
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

const several = (host: string) =>
  host.split(/\s*(?:,|&|\band\b)\s*/).filter((part) => part && !SUFFIX.test(part)).length > 1;

/** The show's name with its host, unless the name says who already. */
function hosted({ title, host }: Show): string {
  return host && !title.toLowerCase().includes(host.toLowerCase())
    ? `${title} with ${host}`
    : title;
}

function whoChooses(on: Show, many: boolean): string {
  if (on.usual) return `${on.host} usually ${many ? 'choose' : 'chooses'} the music at this hour`;
  return `${on.host} ${many ? 'are' : 'is'} choosing the music`;
}

/**
 * Who is behind what is on: the person on air, their show and what follows it. Only what the
 * station's schedule (or its feed) says. A person is said to choose the music only where the
 * schedule names one and a song is on; with no name nobody is made up, and with no schedule these
 * are empty.
 */
export function behind(st: StationRow, now: number, locale?: string): Behind {
  const on = st.on_now && !st.on_now.always ? st.on_now : undefined;
  const then = st.up_next && !st.up_next.always ? st.up_next : undefined;
  const song = isSong(st) && Boolean(st.title);
  const who = on?.host && song ? whoChooses(on, several(on.host)) : '';

  let show = '';
  if (on) {
    const name = who ? on.title : hosted(on);
    // A news station's title is already the programme's name.
    if (name.toLowerCase() !== st.title?.toLowerCase()) {
      const end = on.open || on.end === undefined ? null : endLabel(on.end, now, locale);
      show = end === null ? name : `${name} ${on.usual ? 'usually until' : 'until'} ${end}`;
    }
  } else if (!st.on_now && song) {
    show = st.show ?? '';
  }

  const next =
    then && then.start > now
      ? `Next${then.usual ? ', usually' : ''} at ${endLabel(then.start, now, locale)}: ${hosted(then)}`
      : '';

  return { who, show, next };
}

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
