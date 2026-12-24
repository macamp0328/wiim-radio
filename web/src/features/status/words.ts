// What the Status screen says, as plain functions. The wording is kept apart from the look, so that
// a change of look does not change what the screen tells you.
import {
  type Device,
  type Feed,
  type FeedGuide,
  formatWhen,
  SITE_NAME,
  type Station,
  type StatusAnswer,
  stateOf,
} from '../../api';
import { sentence } from '../../theme/sentence';

/** How long a feed may answer and name nothing before it gets a line saying so (seconds). */
export const QUIET_AFTER_S = 1800;
/** How long a firmware change is pointed out. */
export const CHANGE_DAYS = 7;

/** One line of words. `bad` is a fault, `hold` is something to notice, `plain` is the rest. */
export interface Line {
  text: string;
  tone: 'plain' | 'bad' | 'hold';
}

const plain = (text: string): Line => ({ text, tone: 'plain' });
const bad = (text: string): Line => ({ text, tone: 'bad' });
const hold = (text: string): Line => ({ text, tone: 'hold' });

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "8 s", "12 min", "3 h", "2 days": an age for a narrow column. */
export function span(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 90) return `${s} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 129600) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} days`;
}

/** "8 s ago", or "just now". */
export function ago(seconds: number): string {
  return seconds < 4.5 ? 'just now' : `${span(seconds)} ago`;
}

// ---- streamers ----

/** The words for what a streamer is doing. Every state in `dashboard.BUSY` has one. */
export const DOING: Readonly<Record<string, string>> = {
  play: 'playing',
  pause: 'paused',
  load: 'loading',
  loading: 'loading',
};

/** "Leads the house · playing The Current". A streamer that is off is normal, and said plainly. */
export function streamerLine(s: Device, leader: Device | null, feeds: readonly Feed[]): string {
  if (!s.ok) return 'Off, or not answering';
  const place = s.leader
    ? 'Leads the house'
    : s.synced
      ? 'Following the leader'
      : s.grouped
        ? 'In another group'
        : 'On its own';
  const bits = [place];
  const state = stateOf(s, leader);
  if (state !== undefined) {
    const doing = DOING[state] ?? 'stopped';
    const slot = s.synced ? leader?.slot : s.slot;
    const station = slot ? feeds.find((f) => f.slot === slot) : undefined;
    bits.push(station && doing !== 'stopped' ? `${doing} ${station.name}` : doing);
  }
  return bits.join(' \u00b7 ');
}

export function volumeWords(s: Device): string {
  if (s.volume === undefined || s.volume === null || s.volume === '') return '';
  return `Volume ${s.volume}${s.muted ? ', muted' : ''}`;
}

/** "2026-12-20" as "20 Dec". Anything else comes back as it is. */
function shortDay(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export type FirmwareWords =
  /** Nothing is known. */
  | { kind: 'none' }
  /** The same as ever: it sits beside the volume. */
  | { kind: 'same'; text: string }
  /** It changed lately and its preset table still reads right. */
  | { kind: 'changed'; text: string }
  /** It changed and nothing will be written to it. No button clears this. */
  | { kind: 'refused'; text: string; problems: readonly string[] };

export function firmwareWords(s: Device, now: number): FirmwareWords {
  const f = s.firmware;
  if (!f?.now) return { kind: 'none' };
  if (f.problems?.length) {
    return {
      kind: 'refused',
      text: `Its firmware changed from ${f.was} to ${f.now}, and its preset table no longer reads the way ${SITE_NAME} writes it. Presets will not be written to it until that has been looked at on the Mac.`,
      problems: f.problems,
    };
  }
  const changed = f.since ? new Date(`${f.since}T12:00:00`).getTime() / 1000 : Number.NaN;
  if (f.was && now - changed < CHANGE_DAYS * 86400) {
    return {
      kind: 'changed',
      text: `Firmware changed on ${shortDay(f.since)}, from ${f.was} to ${f.now}. Its preset table still reads the way ${SITE_NAME} writes it, so presets are safe to write.`,
    };
  }
  return { kind: 'same', text: `Firmware ${f.now}` };
}

export function behindWords(behind: number, of: number): string {
  return `${behind} of ${of} ${behind === 1 ? 'presets is' : 'presets are'} behind the lineup.`;
}

// ---- station feeds ----

export function feedsSummary(feeds: readonly Feed[]): Line {
  if (feeds.some((f) => f.state === 'waiting')) return plain('First answers coming');
  const answering = feeds.filter((f) => f.state !== 'stale' && f.state !== 'failing').length;
  const unread = feeds.filter((f) => f.guide?.state === 'failing').length;
  const text = `${answering} of ${feeds.length} answering${unread ? `, ${count(unread, 'schedule')} not read` : ''}`;
  return answering === feeds.length && !unread ? plain(text) : bad(text);
}

/**
 * The server says "artist / title" as one text; the screen says "title, artist", the title first
 * as everywhere else. `on` is what the store holds for the same station: while it is the same
 * song it says for certain which part is which, and that a programme's name is not two parts.
 */
export function titleFirst(said: string, on?: Pick<Station, 'title' | 'artist' | 'note'>): string {
  if (on?.title && on.artist && said === `${on.artist} / ${on.title}`) {
    return `${on.title}, ${on.artist}`;
  }
  if (said === on?.note || said === on?.title) return said;
  const at = said.indexOf(' / ');
  return at < 0 ? said : `${said.slice(at + 3)}, ${said.slice(0, at)}`;
}

/** The middle of a feed's row. */
export function feedSaid(f: Feed): string {
  if (f.state === 'ok') return f.said || 'Nothing named';
  return f.state === 'waiting' ? 'Waiting for the first answer' : 'Not answering';
}

/** The end of a feed's row: how old its last answer is, or how long it has not been answering. */
export function feedAge(f: Feed, now: number): string {
  if (f.state === 'waiting') return '';
  const since = f.state === 'ok' ? f.good : (f.failing_since ?? f.good);
  return since ? span(now - since) : 'never';
}

function guideLines(g: FeedGuide, now: number): Line[] {
  if (g.state === 'none') return [plain('Programme schedule: none to read.')];
  const read = g.good ? `${count(g.shows, 'show')}, read ${ago(now - g.good)}` : 'not read yet';
  const said =
    g.state === 'failing'
      ? `The last read failed. ${sentence(g.error || '')}${g.good ? ` Still showing the ${read}.` : ''}`
      : g.state === 'waiting'
        ? 'Not read yet.'
        : `${read.charAt(0).toUpperCase()}${read.slice(1)}.`;
  const line = `Programme schedule: ${g.source}. ${said.trim()}`;
  return [
    g.state === 'failing' ? bad(line) : plain(line),
    ...g.notes.map((note) => plain(sentence(note))),
  ];
}

/** Who picks the music now (#274): a few words for the row, and a sentence for the opened one. */
const PICKING = {
  person: [
    'A person picks now',
    'The station or reporting says a person picks the music at this hour.',
  ],
  talk: ['Talk now', 'This hour is talk, not music.'],
  unknown: [
    'Nobody says who picks',
    'Nobody we can rely on says who picks the music at this hour.',
  ],
} as const;

export function pickingWords(f: Feed): { row: string; detail: string } | null {
  if (!f.picking) return null;
  // A word this page does not know is no claim at all.
  const [row, detail] = PICKING[f.picking] ?? PICKING.unknown;
  return { row, detail };
}

/** What an opened feed row says: its trouble, its last answer, its source, notes and schedule. */
export function feedDetails(f: Feed, now: number, publicSite = false): Line[] {
  const lines: Line[] = [];
  if (f.failing_since) {
    lines.push(
      bad(`Failing since ${formatWhen(f.failing_since)}. ${sentence(f.error || '')}`.trim()),
    );
  }
  if (f.state === 'stale')
    lines.push(plain('Its key still shows the last good answer, greyed out.'));
  if (f.state !== 'ok' && f.said) {
    lines.push(plain(`Last said: ${f.said}${f.good ? ` (${ago(now - f.good)})` : ''}`));
  }
  if ((f.state === 'stale' || f.state === 'failing') && !f.said) {
    lines.push(plain('It has given no answer to show.'));
  }
  if (f.state === 'ok') {
    if (f.said) lines.push(plain(`Says: ${f.said}${f.good ? ` (${ago(now - f.good)})` : ''}`));
    if (!f.heard) {
      const since = publicSite ? 'yet' : 'since the dashboard started';
      lines.push(bad(`Answering, but it has named nothing ${since}.`));
    } else if (now - f.heard > QUIET_AFTER_S) {
      lines.push(bad(`Answering, but it last named anything ${ago(now - f.heard)}.`));
    }
  }
  const picking = pickingWords(f);
  if (picking) lines.push(plain(picking.detail));
  lines.push(plain(`Source: ${f.source}`), ...f.notes.map((note) => plain(sentence(note))));
  if (f.guide) lines.push(...guideLines(f.guide, now));
  return lines;
}

// ---- version, YouTube Music, HTTPS ----

export function updateLines(d: StatusAnswer): Line[] {
  const u = d.updates;
  if (!u) return [];
  const lines: Line[] = [];
  let text: string;
  if (!u.on) text = `Does not update itself. ${sentence(u.why || '')}`;
  else if (!u.checked) text = 'Updates itself from GitHub. It has not looked yet.';
  else {
    text = `Updates itself from GitHub. Looked ${ago(d.now - u.checked)}: ${u.result || 'no answer'}.${u.doing ? ` Now ${u.doing}.` : ''}`;
  }
  lines.push(u.on && u.problem ? bad(text.trim()) : plain(text.trim()));
  if (u.held) {
    lines.push(
      hold(
        `Gone back one version. It will not update itself onto ${u.held} again. It moves on when GitHub has something newer, or with Update to latest main in the menu.`,
      ),
    );
  }
  if (u.refused) {
    lines.push(
      bad(
        `It did not take ${u.refused}: its tests failed on this Mac${u.refused_why ? ` (${u.refused_why}).` : '.'}`,
      ),
    );
  }
  if (u.back) lines.push(plain(`Go back one version in the menu would return to ${u.back}.`));
  return lines;
}

export function youtubeHead(y: StatusAnswer['youtube']): string {
  return y.connected ? 'Connected' : y.auth_expired ? 'Sign-in has expired' : 'Not connected';
}

export function savedLine(y: StatusAnswer['youtube']): Line {
  const waiting = y.waiting
    ? `, ${y.waiting} waiting to reach the playlist`
    : y.saved
      ? ', all on the playlist'
      : '';
  const text = `${count(y.saved, 'saved song')}${waiting}.`;
  return y.waiting && !y.connected ? bad(text) : plain(text);
}

const HTTPS_MODES: Readonly<Record<string, string>> = {
  local_ca: 'On (local certificate)',
  custom: 'On (custom certificate)',
  proxy: 'On (hosted proxy)',
  off: 'Off',
};

export function httpsHead(h: StatusAnswer['https']): string {
  return HTTPS_MODES[h.mode] ?? (h.enabled ? 'On' : 'Off');
}

/** The address to link, only when it really is an https one. */
export function httpsAddress(url: string): string | null {
  return /^https:\/\/[^\s]+$/i.test(url) ? url : null;
}

export function certificateDay(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
