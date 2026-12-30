// Every word of "What changed" but the entries (entries.json). A DRAFT AWAITING MILES (30 Dec 2026): from
// docs/design/drawings/562-welcome/copy.md, part 5. The entries that say `"draft": true` are awaiting him too.
import type { BuildAnswer } from '../../api';

export const TITLE = 'What changed';
/** Under it on its row in More. */
export const ROW = 'On the radio, newest first';
/** Said, not shown, where the row has its dot. */
export const UNSEEN = 'Something new.';

/** The introduction, round its one link. */
export const INTRO = {
  before:
    'This radio gets repaired in the open, most days. Below is what you might notice. The rest was plumbing, and it is ',
  link: 'all on GitHub',
  after: ', including the parts where it broke first.',
} as const;
export const LOG = 'https://github.com/macamp0328/wiim-radio/blob/main/CHANGELOG.md';

export const NONE = 'Nothing yet. It is all still plumbing.';

/** '2026-12-30' -> '30 December 2026'. A day is a day: the same one wherever it is read. */
export function dayWords(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Which version this page is, from the stamp of its build. '' when the stamp does not say. */
export function versionLine(build: BuildAnswer | null): string {
  const version = /^v(\d+)$/.exec(build?.version ?? '')?.[1];
  const day = build?.date ?? '';
  if (!version || !/^\d{4}-\d\d-\d\d$/.test(day)) return '';
  return `This is version ${version}, from ${dayWords(day)}.`;
}
