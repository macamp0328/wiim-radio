// The joke told when the signal is gone (issue #188): the station is already in the air, and an
// antenna needs no tech company. A few lines that take turns.

export const ANTENNA_JOKES = [
  'Get an antenna. The station is already in the air all around you.',
  'OTA for the win. No tech company needed.',
  'An antenna has never once said "buffering".',
  'Try a bent coat hanger. No account, no update, no tech company.',
];

/**
 * Only a station that says where it sits on the FM dial is in the air to be caught. The page has no
 * other way to know (a station's name is all it is told), so one that leaves its number out gets no
 * joke, which is the safe way to be wrong.
 */
export function hasDial(name: string): boolean {
  return /\b(8[7-9]|9\d|10[0-7])\.\d\b/.test(name);
}
