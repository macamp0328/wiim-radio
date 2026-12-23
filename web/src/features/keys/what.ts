// What a station key says about its station: the song box and the spoken name. Plain functions
// of one station's row, so the same words reach the screen and the screen reader.
import { isSong, type StationRow, showName, sounds } from '../../api';
import { bare } from '../strip/words';

export interface SongBox {
  /**
   * song       a song: title, then artist
   * programme  a programme, not a song: its name, then the feed's own second line if it has one
   * down       the feed said nothing but a note ("Feed unavailable")
   * none       nothing heard yet
   */
  kind: 'song' | 'programme' | 'down' | 'none';
  /** The first, green line (up to two lines, or one when a note sits below). */
  main: string;
  /** The second, teal line. */
  sub: string;
  /** A quiet third line, in amber, when the feed is late. */
  note: string;
}

/**
 * Only a number the server really sent is shown or spoken. Until the listener count exists (#98) the
 * store makes one up (`listenersAreSample`), and a made-up number is not drawn or read out.
 */
export function showsListeners(st: Pick<StationRow, 'listeners' | 'listenersAreSample'>): boolean {
  return !st.listenersAreSample && st.listeners > 0;
}

/** What the song box of a station shows. Every box is the same size whatever this returns. */
export function songBox(st: StationRow): SongBox {
  const late = st.stale ? 'Feed is late' : '';
  if (isSong(st)) {
    return { kind: 'song', main: st.title ?? '', sub: st.artist ?? '', note: late };
  }
  if (st.kind === 'programme' && (st.on_now || st.title)) {
    const name = st.on_now ? showName(st.on_now) : (st.title ?? '');
    // The feed's own second line: its artist, or its show when that says more than the name does.
    const same = (a: string) => a.trim().toLowerCase() === name.trim().toLowerCase();
    const sub =
      [st.artist, st.show].find(
        (t): t is string => typeof t === 'string' && t.trim() !== '' && !same(t),
      ) ?? '';
    return { kind: 'programme', main: name, sub, note: late };
  }
  if (st.note) return { kind: 'down', main: st.note, sub: '', note: '' };
  return { kind: 'none', main: 'No song info', sub: '', note: late };
}

/**
 * The show on now, for the line a tall key has under its city (a wide window). Empty for a station
 * that is one programme around the clock, and where the song box already names the show.
 */
export function showOn(st: StationRow): string {
  const on = st.on_now;
  if (on?.always || songBox(st).kind === 'programme') return '';
  // with no schedule, the show its feed names, as in the strip
  return bare(on?.title ?? (isSong(st) && st.show ? st.show : ''));
}

/** What the key prints as the name: "KEXP 90.3" is "KEXP" (the frequency stays in the spoken name). */
export function shortName(name: string): string {
  return name.replace(/\s+\d{2,3}\.\d$/, '') || name;
}

/**
 * How wide each letter of Bagel Fat One is, in hundredths of its size: measured from the font, and
 * rounded up into a few groups so a name is never set too large. */
const WIDTHS: Record<string, string> = {
  26: 'ijl',
  30: "',.I|",
  36: ':;',
  44: '!()/f',
  51: '1*r',
  55: '-acehnstuvz',
  60: '3679FJLbdgkopqxy',
  65: '0258BEKPRSZ',
  71: '4ACDGHNOQTUVXY',
  81: '#%&m',
  84: 'Mw',
  93: '@W',
};
const WIDTH = new Map(
  Object.entries(WIDTHS).flatMap(([w, letters]) => [...letters].map((c) => [c, Number(w)])),
);

/** The width of a text in the name's letters, in ems. */
export function ems(text: string): number {
  // an accent stands over its letter; a letter the font does not have is as wide as they come
  const letters = [...text.normalize('NFD').replace(/\p{M}/gu, '')];
  return letters.reduce((sum, c) => sum + (c === ' ' ? 18 : (WIDTH.get(c) ?? 100)), 0) / 100;
}

/**
 * The width of a name set in two lines, in ems: of all the places it can break between words, the
 * one that leaves the longer line shortest. The key sizes the name by it (keys.css).
 */
export function nameEms(name: string): number {
  const words = name.trim().split(/\s+/);
  const breaks = words.map((_, i) =>
    Math.max(ems(words.slice(0, i).join(' ')), ems(words.slice(i).join(' '))),
  );
  return Math.min(...breaks);
}

/** "KEXP 90.3, Seattle. Playing: Not Strong Enough by boygenius. 3 listening." */
export function spokenName(st: StationRow): string {
  const box = songBox(st);
  const head = `${st.name}, ${st.city}.`;
  const lead = st.tuning ? 'Tuning in.' : sounds(st) ? 'Playing:' : 'On now:';
  let said: string;
  switch (box.kind) {
    case 'song':
      said = box.sub ? `${box.main} by ${box.sub}.` : `${box.main}.`;
      break;
    case 'programme':
      said = `programme ${box.main}.`;
      break;
    case 'down':
      said = `${box.main}.`;
      break;
    default:
      said = 'no song information.';
  }
  const lateNote = box.kind !== 'down' && st.stale ? ' The feed is late, so this may be old.' : '';
  const listeners = showsListeners(st) ? ` ${st.listeners} listening.` : '';
  const badges = (st.badges ?? []).map((badge) => ` ${badge.name}.`).join('');
  // While tuning in there is no "now": just say so.
  return st.tuning
    ? `${head} ${lead}${badges}${listeners}`
    : `${head} ${lead} ${said}${lateNote}${badges}${listeners}`;
}
