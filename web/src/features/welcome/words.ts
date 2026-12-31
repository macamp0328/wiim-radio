// Every word of the welcome that a listener reads or hears, in one place, so that they are easy to swap.
//
// Miles approved these words on 31 Dec 2026, with this headline. They are set C of
// docs/design/drawings/562-welcome/copy.md but for that: "we didn't make a radio, we are simply providing
// a more pleasant front door". So nothing here says that On Air made a radio, and nothing names spite ("too on
// the nose"): the crossing-out is the only edge. A new word is his to approve.
// The page's description (`web/index.html`) uses the same plain sentence: change the two together.
// (Its number is typed, and tests/test_stations.py holds it to the lineup.)

const NUMBERS = [
  'No',
  ...['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'],
  ...['Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen'],
  ...['Nineteen', 'Twenty', 'Twenty-one', 'Twenty-two', 'Twenty-three', 'Twenty-four'],
];

/** How many stations, as a sentence begins. It comes from the lineup and is never typed. */
export const counted = (stations: number): string => NUMBERS[stations] ?? String(stations);

/** The name of the piece, for a screen reader. */
export const NAME = 'Welcome';

export const HEAD = 'Radio was already on. I made it a front door.';

/** The sentence that lost its nerve: how it begins, what the creature crosses out, what it writes instead. */
export const POLITE = {
  begins: 'Streaming was a solution',
  wrong: 'we all needed.',
  right: 'in search of a problem.',
};

/** The plain sentence comes first here: a search engine may quote this, and not the lines above. */
export const plainly = (stations: number): string =>
  `${counted(stations)} live stations. Touch one. Free, no account. Some DJs bring their own records.`;
export const MONEY =
  'Most are paid for by the people who listen. If one gets you, send it some money, not me.';

/** Under the letter, or null for nothing. */
export const SIGNED: string | null = null;

/** The button. It closes the letter and plays nothing. */
export const CLOSE = 'Fair enough';

/** The two ways off the letter. (Set C has longer ones: "The stations, and why these" and "What I keep fixing".) */
export const LINKS = { stations: 'The stations', changes: 'What changed' } as const;

/** What the creature does, said once to a screen reader, as a picture's text: as it moves, and standing still. */
export const ACT = `A small stick creature jumps down on to the letter with a pen. It crosses out "${bare(POLITE.wrong)}", writes "${bare(POLITE.right)}" in red, and sits on the edge, pleased.`;
export const STILL = `A small stick creature with a pen stands on the edge of the letter. It has crossed out "${bare(POLITE.wrong)}" and written "${bare(POLITE.right)}" in red.`;

/** The row in More that brings the letter back. */
export const ROW = { title: 'What is this?', sub: 'The letter from the first visit, again' };

function bare(words: string): string {
  return words.replace(/\.$/, '');
}
