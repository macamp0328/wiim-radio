// What a station key says about its station: the song box and the spoken name. Plain functions
// of one station's row, so the same words reach the screen and the screen reader.
import { isSong, type StationRow, showName } from '../../api';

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

/** What the key prints as the name: "KEXP 90.3" is "KEXP" (the frequency stays in the spoken name). */
export function shortName(name: string): string {
  return name.replace(/\s+\d{2,3}\.\d$/, '') || name;
}

/** Has the name a word too long for the key at the usual size? "Eclectic24" is; "Current" is not. */
export function longWord(name: string): boolean {
  return name.split(/\s+/).some((word) => word.length >= 10);
}

/** The one or two capital letters or so drawn in the logo square when there is no logo. */
export function markOf(name: string): string {
  const words = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((w) => w && !/^\d/.test(w));
  if (words.length === 0) return name.trim().slice(0, 3).toUpperCase();
  if (words.length === 1) return (words[0] ?? '').slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase();
}

/** "KEXP 90.3, Seattle. Playing: Not Strong Enough by boygenius. 3 listening." */
export function spokenName(st: StationRow): string {
  const box = songBox(st);
  const head = `${st.name}, ${st.city}.`;
  const lead = st.tuning ? 'Tuning in.' : st.playing ? 'Playing:' : 'On now:';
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
  // While tuning in there is no "now": just say so.
  return st.tuning
    ? `${head} ${lead}${listeners}`
    : `${head} ${lead} ${said}${lateNote}${listeners}`;
}
