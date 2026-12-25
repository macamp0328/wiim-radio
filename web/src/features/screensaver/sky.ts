// The real sky over the listener, for the cover's coming and going (Sleeve.tsx) and the weather (Weather.tsx): where
// the sun and the moon stand, what the light is like, how much of the moon is lit, and the season. All of it
// is sums on the clock and the place the page already has: nothing is asked of anybody.
//
// The sums are the usual short ones (Astronomical Algorithms, J. Meeus; good to about a degree).
import type { Place } from '../../api';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const TILT = 23.4397 * RAD;
const { sin, cos, tan, asin, atan2, PI } = Math;

export type Light = 'dawn' | 'day' | 'dusk' | 'night';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** Where something stands: degrees over the horizon, and degrees clockwise from north. */
export interface Stand {
  altitude: number;
  azimuth: number;
}

export interface Sky {
  light: Light;
  season: Season;
  /** Winters bring snow here. */
  cold: boolean;
  sun: Stand;
  moon: Stand;
  /** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  phase: number;
}

/** From the ecliptic to how far round and how far up in the sky. */
const equatorial = (l: number, b: number) => ({
  ra: atan2(sin(l) * cos(TILT) - tan(b) * sin(TILT), cos(l)),
  dec: asin(sin(b) * cos(TILT) + cos(b) * sin(TILT) * sin(l)),
});

function stand(days: number, { lat, lon }: { lat: number; lon: number }, l: number, b: number) {
  const { ra, dec } = equatorial(l, b);
  const hour = (280.16 + 360.9856235 * days + lon) * RAD - ra;
  const phi = lat * RAD;
  return {
    altitude: asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(hour)) / RAD,
    azimuth: (atan2(sin(hour), cos(hour) * sin(phi) - tan(dec) * cos(phi)) / RAD + 180 + 360) % 360,
  };
}

/** The middle of the map, when nobody says where the listener is. */
const MIDDLE = { lat: 39, lon: -98 };

export function skyAt(ms: number, place: Pick<Place, 'lat' | 'lon'> | null): Sky {
  const at = place ?? MIDDLE;
  const days = ms / DAY_MS + 2440587.5 - 2451545;
  const m = (357.5291 + 0.98560028 * days) * RAD;
  const centre = (1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m)) * RAD;
  const sunAt = m + centre + 102.9372 * RAD + PI;
  const moonAt =
    (218.316 + 13.176396 * days + 6.289 * sin((134.963 + 13.064993 * days) * RAD)) * RAD;
  const moonUp = 5.128 * sin((93.272 + 13.22935 * days) * RAD) * RAD;
  const sun = stand(days, at, sunAt, 0);
  const round = (moonAt - sunAt) / (2 * PI);
  const light =
    sun.altitude < -6 ? 'night' : sun.altitude > 8 ? 'day' : sun.azimuth < 180 ? 'dawn' : 'dusk';
  // By the listener's own month, near enough: December to February is winter in the north.
  const quarter = Math.floor(((new Date(ms + at.lon * 240_000).getUTCMonth() + 1) % 12) / 3);
  const seasons = ['winter', 'spring', 'summer', 'autumn'] as const;
  return {
    light,
    season: seasons[(quarter + (at.lat < 0 ? 2 : 0)) % 4] ?? 'summer',
    cold: Math.abs(at.lat) >= 37.5,
    sun,
    moon: stand(days, at, moonAt, moonUp),
    phase: round - Math.floor(round),
  };
}

/** One step from the middle of the map towards something in the sky, or under the horizon: east is right. */
function towards({ altitude, azimuth }: Stand): [x: number, y: number] {
  const x = sin(azimuth * RAD) * cos(altitude * RAD);
  const y = -sin(altitude * RAD);
  // Nearly overhead or nearly due north or south at the horizon: still a whole step.
  const long = Math.hypot(x, y) || 1;
  return [x / long, y / long];
}

/** At night, and over the horizon: only then does the cover come as the moon. */
export const moonIsOut = ({ light, moon }: Sky) => light === 'night' && moon.altitude > 0;

/**
 * What goes by outside. Snow only where winters are cold (about the line from San Francisco to Richmond); south
 * of it the leaves come down in winter. In summer it is dust in the sun, or fireflies when that is gone.
 */
export function driftOf({
  season,
  light,
  cold,
}: Sky): 'snow' | 'petal' | 'leaf' | 'mote' | 'firefly' {
  if (season === 'winter') return cold ? 'snow' : 'leaf';
  if (season === 'spring') return 'petal';
  if (season === 'autumn') return 'leaf';
  return light === 'day' || light === 'dawn' ? 'mote' : 'firefly';
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Where the cover comes from and goes back to, and where its shadow falls. It is the sun by day, the moon when
 * one is out at night, and else the sun again, which is then under the horizon.
 */
export function skyStyle(sky: Sky): Record<`--sky-${string}`, string | number> {
  const body = moonIsOut(sky) ? sky.moon : sky.sun;
  const [x, y] = towards(body);
  // Long towards evening and in the morning, short at noon. With nothing up it is straight below.
  const long =
    body.altitude < 0
      ? 0
      : Math.min(1, 0.25 / Math.max(0.05, tan(Math.max(1, body.altitude) * RAD)));
  return {
    '--sky-x': round(x),
    '--sky-y': round(y),
    '--sky-shade': round(-x * long),
  };
}

/** The dark part of the moon, in a box of 100: the lit edge is on the right while it grows. */
export function moonShade(phase: number): string {
  const grows = phase < 0.5;
  const thin = phase < 0.25 || phase > 0.75;
  const bulge = round(50 * Math.abs(cos(2 * PI * phase)));
  return `M50 0A50 50 0 0 ${grows ? 0 : 1} 50 100A${bulge} 50 0 0 ${grows === thin ? 0 : 1} 50 0Z`;
}
