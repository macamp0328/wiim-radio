// The list itself is entries.json. The release writes it (tools/release.py): it puts the "For listeners:" words of a
// changelog.d/ fragment at the top, with the day and the version. A pull request edits it only to take out an entry
// that its own replaces, or to put a word right.
import list from './entries.json';

export interface Change {
  /** '2026-12-30' */
  date: string;
  /** 'v243'. Kept for us; the page leaves it off. */
  version: string;
  title: string;
  /** One or two, 20 words each at most. */
  lines: string[];
  /** Its words still wait for Miles. */
  draft?: boolean;
}

/** Newest first. */
export const CHANGES: readonly Change[] = list;

/** The same, a day at a time: most days had more than one. */
export function byDay(changes: readonly Change[]): { date: string; changes: Change[] }[] {
  const days: { date: string; changes: Change[] }[] = [];
  for (const change of changes) {
    const last = days.at(-1);
    if (last?.date === change.date) last.changes.push(change);
    else days.push({ date: change.date, changes: [change] });
  }
  return days;
}
