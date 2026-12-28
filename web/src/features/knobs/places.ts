// WHERE EACH STATION SITS between the two knobs' ends (#275). Every number here is opinion, picked by
// hand from what the repository says about the station (docs/station-research.md,
// docs/who-picks-the-music.md, docs/station-stories/), and Miles's to correct: change the number.
//
//   tea    0 a cup of tea ... 100 a boilermaker
//   odd    0 know the tune ... 100 what is this?
//   range  1 keeps to one thing ... 5 anything goes: one that ranges answers to more settings
//   talk   news and talk, which has no place between the ends: the Talk side of the switch
//
// A station with no line here is never offered: nothing is guessed. A programme that sounds different
// from its station counts while the station's guide names it, by the start of that name. WFMT's guide
// names no programmes, so its opera and The Midnight Special stay where WFMT usually sits.

export type Spot = { tea: number; odd: number; talk?: never } | { talk: true };

export type StationPlace = Spot & {
  range: number;
  shows?: Readonly<Record<string, Spot>>;
};

export const PLACES: Readonly<Record<string, StationPlace>> = {
  // Austin's own bands beside new records; about half chosen by the host, 41% of a week's plays repeats.
  'KUTX 98.9': { tea: 52, odd: 40, range: 3 },
  // No playlist and no rotation: 1950s rock, prog and music by religious cults in one week.
  'WFMU 91.1': {
    tea: 66,
    odd: 97,
    range: 5,
    shows: {
      // 1950s rock and roll and rarities.
      "Fool's Paradise": { tea: 76, odd: 90 },
    },
  },
  // New music and live sessions; 14% repeats and 1,618 artists in a week.
  'KEXP 90.3': { tea: 62, odd: 68, range: 4 },
  // Brass, blues, R&B, Cajun and zydeco, mostly volunteers with their own records.
  'WWOZ 90.7': {
    tea: 62,
    odd: 52,
    range: 3,
    shows: {
      'Tiene Sabor': { tea: 74, odd: 66 }, // Latin dance music.
      'Soul Power': { tea: 76, odd: 52 }, // Soul and funk on a Saturday night.
    },
  },
  // Classical and opera, but never only that; the great names are tunes many people know.
  'WFMT 98.7': { tea: 12, odd: 34, range: 2 },
  // Student freeform that puts unlike records side by side; 18% repeats.
  'WXYC 89.3': { tea: 50, odd: 90, range: 5 },
  // Polished indie and 90s favourites; one song 19 times in a week, 51% repeats.
  'The Current': {
    tea: 48,
    odd: 24,
    range: 2,
    shows: {
      'The Local Show': { tea: 56, odd: 58 }, // Minnesota bands, many of them new.
    },
  },
  // Deep jazz, whole days for one musician, then classical, hip-hop and reggae; 8% repeats.
  'WKCR 89.9': { tea: 30, odd: 82, range: 4 },
  // News and talk, but for its folk on weekend nights.
  'WUNC 91.5': {
    talk: true,
    range: 1,
    shows: {
      'Back Porch Music': { tea: 18, odd: 48 }, // Folk and acoustic.
    },
  },
  // Free-form college radio: punk, noise and metal on weekdays; 9% repeats.
  'KXLU 88.9': {
    tea: 92,
    odd: 85,
    range: 4,
    shows: {
      'Alma del Barrio': { tea: 74, odd: 58 }, // Salsa and Latin music.
      'The Reggae Show': { tea: 56, odd: 64 },
    },
  },
  // Easy rock and songwriters by day, turns corners at night; 39% repeats.
  'WYEP 91.3': {
    tea: 42,
    odd: 36,
    range: 3,
    shows: {
      'Bluegrass Jam Session': { tea: 46, odd: 62 },
    },
  },
  // Jazz is the spine, with R&B mixed in.
  'WNCU 90.7': {
    tea: 30,
    odd: 52,
    range: 3,
    shows: {
      'Democracy Now': { talk: true },
      'All Blues Central': { tea: 56, odd: 42 },
      'Hallelujah Praise': { tea: 48, odd: 36 }, // Gospel.
    },
  },
  // Commercial hits from the 1970s on, that you mostly know.
  '104.5 Dave FM': { tea: 66, odd: 3, range: 2 },
  // Record collectors, a new theme every few hours; 3% repeats, the fewest measured.
  'WMSE 91.7': { tea: 64, odd: 86, range: 5 },
  // Songwriters, roots and long interviews; the home of World Cafe; 37% repeats.
  'WXPN 88.5': {
    tea: 32,
    odd: 28,
    range: 3,
    shows: {
      'Sleepy Hollow': { tea: 6, odd: 46 }, // Quiet music for a weekend morning.
      'The Blues Show': { tea: 56, odd: 46 },
      'The Folk Show': { tea: 18, odd: 42 },
    },
  },
  // Freeform with a rule to mix kinds of music your grandmother would tell apart; 11% repeats.
  'KALX 90.7': { tea: 72, odd: 94, range: 5 },
  // New indie, soul and hip-hop with Nashville artists; 41% repeats.
  'WNXP 91.1': { tea: 56, odd: 30, range: 2 },
  // Hip-hop and R&B that takes requests, with room for local artists.
  'The Drop 104.7': { tea: 82, odd: 36, range: 2 },
};
