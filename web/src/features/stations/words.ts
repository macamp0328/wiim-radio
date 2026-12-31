// Every word of the stations screen that is not the lineup's or a story's, in one place, so that they are
// easy to swap.
//
// THESE ARE A DRAFT. They are part 4 of docs/design/drawings/562-welcome/copy.md (30 Dec 2026, pull request
// 563), and Miles has not approved them yet. Still his to say: the lines in INSTEAD, and whether Dave FM may
// be called "kept for comparison" (part 7 of that file). The words marked "ours" are not in that file: the
// session that built this wrote them (#572).

export const TITLE = 'The stations, and why these';

/** The row in More. (The line under it is ours.) */
export const ROW = { title: 'The stations', sub: 'Who they are, and why these' };

/**
 * The key that sorts the wall by mood, and stays down while it is. (Ours.) The wall opens in the deck's
 * order, with the moods one tap away: Miles, 31 Dec 2026.
 */
export const SORT = 'Sort by mood';

/** By mood, for whoever wants to know which one is for them. Inside a group the deck's order holds. */
export const GROUPS: readonly { title: string; stations: readonly string[] }[] = [
  {
    title: 'Anything can happen',
    stations: ['WFMU 91.1', 'WXYC 89.3', 'KXLU 88.9', 'WMSE 91.7', 'KALX 90.7'],
  },
  {
    title: 'New records',
    stations: ['KUTX 98.9', 'KEXP 90.3', 'The Current', 'WYEP 91.3', 'WXPN 88.5', 'WNXP 91.1'],
  },
  {
    title: 'Jazz, and where it came from',
    stations: ['WWOZ 90.7', 'WKCR 89.9', 'WNCU 90.7'],
  },
  // The last one also takes a station that is in none, so that a new one is never left off the wall.
  {
    title: 'One of each',
    stations: ['WFMT 98.7', 'WUNC 91.5', '104.5 Dave FM', 'The Drop 104.7'],
  },
];

/** In place of the line in src/stories/lines.ts, where that one does not work in a list of all of them. */
export const INSTEAD: Readonly<Record<string, string>> = {
  'WXYC 89.3': 'Student DJs putting records together that have never met.',
  'WMSE 91.7':
    'Volunteers with their own records. Free jazz on Tuesday, big band and salsa on Sunday.',
  'KUTX 98.9': "Austin's own bands beside new records. The host picks close to half.",
  'The Current':
    "Indie from everywhere, with Minnesota's own bands in the ordinary run of the day.",
  'WYEP 91.3':
    'Rock and songwriters by day. Blues, bluegrass, dub and an all-vinyl show on evenings and weekends.',
  'WKCR 89.9': "Columbia's students. Deep jazz, and sometimes a whole day of one musician.",
  'WFMT 98.7':
    "Classical since 1951, with opera, folk on Saturday night and Studs Terkel's old interviews.",
  '104.5 Dave FM':
    'Hits from the 1970s on, from a small city in Montana. It runs on adverts. Kept for comparison.',
};

/** The stations that listeners do not mainly pay for. Said only of one that is on the deck. */
function others(names: readonly string[]): string {
  const fee = names.includes('WXYC 89.3');
  const adverts = names.includes('104.5 Dave FM');
  if (fee && adverts) return ' One runs mainly on a student fee, and one only on adverts.';
  if (fee) return ' One runs mainly on a student fee.';
  return adverts ? ' One runs only on adverts.' : '';
}

/** Above the wall: a paragraph each. `names` is the lineup, so that nothing here is said of a station that left. */
export const introduction = (names: readonly string[], publicSite: boolean): readonly string[] => [
  `A computer did not pick these. A person did. The rule was a real signal on a real tower, DJs who choose the music, and a stream that sounds good. ${
    publicSite
      ? 'Where a station sends more than one, you get the best that plays in every browser.'
      : // Ours: in the house the speakers play it, and they take what a browser cannot.
        'Where a station sends more than one, you get the best of them.'
  } Some stations bend the rule and are here anyway.`,
  `Most are paid for by the people who listen.${others(names)}`,
  'The list changes. Stations come and go, and none of them paid to be here. If one gets you, send it some money.',
];

/** Under the wall, only where that key is on the deck. */
export const LOCAL = 'The white key at the end is public radio for the state you seem to be in.';

// Ours: what the paper with a story says for itself.
export const LOOKING = 'Looking...';
export const FAILED = 'Could not open the story.';
export const PEOPLE = 'Some people to meet';
export const FOLD = 'Fold it up';
