// How each station gets on the air, for the towers on the screensaver (#434). `km` is how far a clear
// FM signal reaches: the FCC's own 60 dBu distance for the licensed power and antenna height, looked
// up in Dec 2026 (geo.fcc.gov/api/contours). Left out where the height is not on file.
//
// Known from the FCC's records or the stations: WXYC and WUNC share one mast; WFMT and WKCR are on
// skyscrapers; WWOZ is on a downtown roof; KALX, Dave FM and The Drop are on hills. The others' kinds
// of tower are a good guess: put one right here when somebody knows better.

export type Kind = 'lattice' | 'wired' | 'skyscraper' | 'hill' | 'mountain' | 'roof';

export interface Air {
  station: RegExp;
  kind: Kind;
  km?: number;
  /** Stations with the same word here are on one mast. */
  shares?: string;
  /**
   * No tower: a pin with its face out at sea. Only for a few, where the towers of the East stand too
   * close (Miles: "a few atlas map pins to the east coast ... use sparingly").
   */
  pin?: boolean;
  /** A dark glass box with two aerials, as in Chicago; else a stepped tower with a spire. */
  box?: boolean;
  /** A tall narrow building under a roof mast. */
  high?: boolean;
}

const AIR: readonly Air[] = [
  { station: /\bKUTX\b/, kind: 'wired', km: 39 },
  { station: /\bWFMU\b/, kind: 'hill', km: 24, pin: true },
  { station: /\bKEXP\b/, kind: 'lattice', km: 38 },
  { station: /\bWWOZ\b/, kind: 'roof', km: 56, high: true },
  { station: /\bWFMT\b/, kind: 'skyscraper', km: 55, box: true },
  { station: /\bWXYC\b/, kind: 'wired', km: 23, shares: 'chapel hill' },
  { station: /\bThe Current\b/, kind: 'wired', km: 67 },
  { station: /\bWKCR\b/, kind: 'skyscraper', km: 33 },
  { station: /\bWUNC\b/, kind: 'wired', km: 81, shares: 'chapel hill' },
  { station: /\bKXLU\b/, kind: 'roof', km: 13 },
  { station: /\bWYEP\b/, kind: 'lattice', km: 39 },
  { station: /\bWNCU\b/, kind: 'lattice', km: 50, pin: true },
  { station: /\bDave FM\b/, kind: 'mountain', km: 34 },
  { station: /\bWMSE\b/, kind: 'roof', km: 15 },
  { station: /\bWXPN\b/, kind: 'wired', km: 42, pin: true },
  { station: /\bKALX\b/, kind: 'hill', km: 24 },
  { station: /\bWNXP\b/, kind: 'lattice', km: 44 },
  { station: /\bThe Drop\b/, kind: 'mountain' },
];

/** A station nobody has looked up yet gets a plain mast, and no claim about its reach. */
export function airOf(name: string): Omit<Air, 'station'> {
  return AIR.find((a) => a.station.test(name)) ?? { kind: 'lattice' };
}
