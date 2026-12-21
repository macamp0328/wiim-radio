// The words and times on the signal map: a chip's mark, the time in a station's city, the time
// zone pills and the two sentences under the map.

/** Two or three letters for a chip: a US call sign without its K or W, else initials. */
export function chipMark(name: string): string {
  const words = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((w) => w && !/^\d/.test(w));
  const call = words.find((w) => /^[KW][A-Z]{3}$/.test(w));
  if (call) return call.slice(1);
  if (words.length <= 1) return (words[0] ?? name.trim()).slice(0, 3).toUpperCase();
  return words
    .map((w) => (/^[A-Z]{2,3}$/.test(w) ? w : w.charAt(0)))
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

export interface ZoneTime {
  /** "12:17" */
  time: string;
  /** "PM" */
  period: string;
  /** The hour of day there, 0 to 23. */
  hour: number;
  /** Minutes ahead of UTC there. */
  offset: number;
  /** "CT" for Central, else whatever the browser calls the zone. */
  short: string;
}

const formats = new Map<string, Intl.DateTimeFormat | null>();

function formatFor(zone: string): Intl.DateTimeFormat | null {
  let format = formats.get(zone);
  if (format === undefined) {
    try {
      format = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZoneName: 'short',
      });
    } catch {
      format = null; // a zone this browser does not know
    }
    formats.set(zone, format);
  }
  return format;
}

/** The time in an IANA zone at `seconds` since 1970, or null for a zone nobody knows. */
export function timeIn(zone: string, seconds: number): ZoneTime | null {
  const format = zone ? formatFor(zone) : null;
  if (!format) return null;
  const parts = Object.fromEntries(
    format.formatToParts(seconds * 1000).map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const wall = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    hour,
    minute,
  );
  return {
    time: `${hour % 12 || 12}:${String(minute).padStart(2, '0')}`,
    period: hour < 12 ? 'AM' : 'PM',
    hour,
    offset: Math.round((wall - Math.floor(seconds / 60) * 60_000) / 60_000),
    short: (parts.timeZoneName ?? zone).replace(/^([A-Z]{1,2})[SD]T$/, '$1T'),
  };
}

export interface ZonePill {
  key: string;
  label: string;
  time: string;
}

export const zoneKey = (t: ZoneTime) => `${t.short} ${t.offset}`;

/** One pill for each time the stations keep, from west to east. */
export function zonePills(zones: readonly string[], seconds: number): ZonePill[] {
  const seen = new Map<string, ZoneTime>();
  for (const zone of zones) {
    const t = timeIn(zone, seconds);
    if (t) seen.set(zoneKey(t), t);
  }
  return [...seen.entries()]
    .sort(([, a], [, b]) => a.offset - b.offset || a.short.localeCompare(b.short))
    .map(([key, t]) => ({ key, label: t.short, time: t.time }));
}

function partOfDay(hour: number): string {
  if (hour >= 5 && hour < 12) return 'in the morning';
  if (hour >= 12 && hour < 17) return 'in the afternoon';
  if (hour >= 17 && hour < 21) return 'in the evening';
  return 'at night';
}

/**
 * "It's 12:17 in the afternoon there, 6 hours behind you." `here` is this device's own minutes
 * ahead of UTC.
 */
export function timeLine(t: ZoneTime, here: number): string {
  const gap = (t.offset - here) / 60;
  const hours = Math.abs(gap);
  const against = gap
    ? `${hours} ${hours === 1 ? 'hour' : 'hours'} ${gap < 0 ? 'behind' : 'ahead of'} you`
    : 'the same time as yours';
  return `It's ${t.time} ${partOfDay(t.hour)} there, ${against}.`;
}

export interface RouteWords {
  station: { name: string; city: string } | null;
  tuning: boolean;
  /** "house" or "phone": where the sound comes out. */
  to: 'house' | 'phone';
  listener: { city: string } | null;
  /** The listener's city is off the drawing. */
  off: boolean;
}

/** The first sentence under the map. With no place for the listener, it claims no route. */
export function routeLine({ station, tuning, to, listener, off }: RouteWords): string {
  if (!station) return 'Nothing is playing. Tap a station to bring it in.';
  const from = station.city || station.name;
  const far = listener && off ? ` Your network puts you near ${listener.city}, off this map.` : '';
  if (tuning) return `Tuning in ${station.name} from ${from}.${far}`;
  if (!listener) return `${station.name}, from ${from}.`;
  return `${from} to your ${to}, over the internet.${far}`;
}
