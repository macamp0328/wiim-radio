// What the Saved songs screen says, as plain functions: badges, links, days and sync results.
// The badge and link rules are pure, so that each state of a saved song can be tested without the
// screen.
import { type SavedSong, type SyncResult, safeHref } from '../../api';
import { sentence } from '../../theme/sentence';

export type BadgeKind = 'ok' | 'pending' | 'error' | 'none';

export interface Badge {
  kind: BadgeKind;
  label: string;
}

/** Where a saved song stands with the YouTube Music playlist. */
export function badgeFor(item: Pick<SavedSong, 'playlist_status' | 'playlist_item_id'>): Badge {
  const status = String(item.playlist_status || '').toLowerCase();
  if (
    status === 'added' ||
    status === 'synced' ||
    status === 'in_playlist' ||
    item.playlist_item_id
  ) {
    return { kind: 'ok', label: 'In playlist' };
  }
  if (status === 'no_match' || status === 'not_found') {
    return { kind: 'none', label: 'No YouTube match' };
  }
  if (status === 'error') return { kind: 'error', label: 'Sync error' };
  return { kind: 'pending', label: 'Pending sync' };
}

/** The song on YouTube Music, or null. Only a plain http or https address is ever a link. */
export function songLink(item: Pick<SavedSong, 'music_url' | 'video_id'>): string | null {
  return safeHref(
    item.music_url ||
      (item.video_id
        ? `https://music.youtube.com/watch?v=${encodeURIComponent(item.video_id)}`
        : null),
  );
}

/** The line under a song that would not go to the playlist. */
export function errorWords(error: string, connected: boolean): string {
  const said = sentence(error.trim());
  const ended = said && !/[.!?]$/.test(said) ? `${said}.` : said;
  const again = connected ? 'It will be tried again at the next sync.' : '';
  return [ended, again].filter(Boolean).join(' ');
}

/** The narrow column of a row: "Today", "Mon" (within six days), else "Dec 5". */
export function savedDay(seconds: number, now: Date, locale?: string): string {
  if (!seconds) return '';
  const when = new Date(seconds * 1000);
  if (when.toDateString() === now.toDateString()) return 'Today';
  const age = now.getTime() - when.getTime();
  if (age >= 0 && age < 6 * 24 * 60 * 60 * 1000) {
    return when.toLocaleDateString(locale ?? [], { weekday: 'short' });
  }
  return when.toLocaleDateString(locale ?? [], { month: 'short', day: 'numeric' });
}

const songs = (n: number): string => `${n} ${n === 1 ? 'song' : 'songs'}`;

/** What the panel says when no sync has just run. */
export function waitingWords(waiting: number, saved: number): string {
  if (waiting > 0) return `${waiting} waiting to reach the playlist.`;
  return saved > 0 ? 'Everything is synced.' : 'Nothing to sync yet.';
}

/**
 * What a sync did: how many went to the playlist, had no match, failed and are still waiting.
 * `null` is a sync that got no answer (or a refusal the server could not explain).
 */
export function syncWords(result: SyncResult | null): string {
  if (!result) return 'Sync did not work. Your songs are still here.';
  if (result.needs_setup) return 'Connect YouTube Music first.';
  if (!result.ok) return `Sync did not work: ${result.error || 'no reason given'}`;
  const synced = Number(result.synced || 0);
  const noMatch = Number(result.no_match || 0);
  const failed = Number(result.failed || 0);
  const left = Number(result.remaining || 0);
  if (!synced && !noMatch && !failed && !left) return 'Everything is synced.';
  const parts = [synced ? `Synced ${songs(synced)}.` : 'Nothing new synced.'];
  if (noMatch) parts.push(`${noMatch} with no YouTube match.`);
  if (failed) parts.push(`${failed} failed.`);
  if (left) parts.push(`${left} remaining.`);
  return parts.join(' ');
}
