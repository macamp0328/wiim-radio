// What the page says of a cast to a TV (#334), in one place: the row in More, the toast and the strip
// say the same words. The TV's name is kept apart, because it may be long: where it is drawn it is cut
// to the eye and spoken whole.
import type { CastNote, CastPhase } from './castMachine';
import type { DeviceWord } from './device';
import type { CastView } from './store';

/** A line with the TV's name in it, or with no name at all (`tv` null). */
export interface CastLine {
  before: string;
  tv: string | null;
  after: string;
}

const plain = (text: string): CastLine => ({ before: text, tv: null, after: '' });

/** "On Den TV. Tap to let go", or "On the TV..." while its name is not known. */
function named(before: string, tv: string | null, after = ''): CastLine {
  if (tv) return { before, tv, after };
  return plain(`${before}${before ? 'the TV' : 'The TV'}${after}`);
}

/** Why the last cast ended or never began. */
export function noteLine(note: CastNote, word: DeviceWord): CastLine {
  switch (note.kind) {
    case 'tap-again':
      return plain('Tap again to choose a TV');
    case 'no-script':
      return plain('Could not reach Google Cast. Tap to try again');
    case 'no-answer':
      return named('', note.tv, ' did not answer. Tap to try again');
    case 'could-not-play':
      return named('', note.tv, ` could not play it. Still on this ${word}`);
    case 'stopped':
      return named('', note.tv, ' has stopped');
    case 'unreachable':
      return named('Could not reach ', note.tv, '. It may still be playing');
    case 'old-tv':
      return named('Cast again to update ', note.tv);
    case 'last':
      return named('Last on ', note.tv);
  }
}

/** Under "Cast to a TV" in More: how it is, and what a tap does when that is not plain. */
export function rowLine(
  { phase, tv, note }: Pick<CastView, 'phase' | 'tv' | 'note'>,
  word: DeviceWord,
): CastLine {
  switch (phase) {
    case 'off':
      return note ? noteLine(note, word) : plain(`The TV plays, this ${word} is the remote`);
    case 'opening':
      return plain('Choose a TV');
    case 'connecting':
      return named('Connecting to ', tv, '. Tap to cancel');
    case 'moving':
      return named('Moving to ', tv, '. Tap to cancel');
    case 'on':
      return named('On ', tv, '. Tap to let go');
    case 'reconnecting':
      return named('Looking for ', tv, '. Tap to let go');
  }
}

/** Where the sound is, or is on its way to: on the strip, and over the lock. */
export function whereLine({ phase, tv }: Pick<CastView, 'phase' | 'tv'>): CastLine {
  switch (phase) {
    case 'reconnecting':
      return named('Looking for ', tv);
    case 'connecting':
      return named('Connecting to ', tv);
    case 'moving':
      return named('Moving to ', tv);
    default:
      return named('On ', tv);
  }
}

export const lineText = ({ before, tv, after }: CastLine): string => `${before}${tv ?? ''}${after}`;

const remote = (phase: CastPhase): boolean => phase === 'on' || phase === 'reconnecting';

/** What to tell somebody who is not looking at the row, when a cast has moved on. Null: nothing. */
export function castNews(
  now: Omit<CastView, 'there'>,
  before: Omit<CastView, 'there'>,
  word: DeviceWord,
): { text: string; kind: 'ok' | 'warn' } | null {
  if (now.phase === 'off' && before.phase !== 'off') {
    // Elsewhere it takes the station's name to say what "it" is.
    const { note } = now;
    if (note?.kind === 'could-not-play' && note.station) {
      return {
        text: lineText(named('', note.tv, ` could not play ${note.station}`)),
        kind: 'warn',
      };
    }
    if (note) return { text: lineText(noteLine(note, word)), kind: 'warn' };
    return remote(before.phase) ? { text: `Back on this ${word}`, kind: 'ok' } : null;
  }
  if (remote(now.phase) && !remote(before.phase)) {
    return { text: lineText(whereLine(now)), kind: 'ok' };
  }
  if (now.status === 'failed' && before.status !== 'failed' && now.name) {
    return { text: lineText(named('', now.tv, ` could not play ${now.name}`)), kind: 'warn' };
  }
  return null;
}
