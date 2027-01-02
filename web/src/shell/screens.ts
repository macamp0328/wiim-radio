import { TITLE as WHAT_CHANGED } from '../features/changes/words';
import type { ScreenName } from './routes';

/** How the shell frames a screen: its heading, and where the back crumb at the bottom goes. */
export interface ScreenSpec {
  title: string;
  /** Small text at the right of the heading. */
  aside?: string;
  /** Where the back crumb goes, and what it says. Default: the deck. */
  back?: { href: string; label: string };
  /** A station is chosen here, so Google's Cast button stands at its head when it covers the deck (#334). */
  casts?: boolean;
  /** Full bleed: no heading, the feature draws the whole screen. */
  bare?: boolean;
}

/** A screen that stacks over the deck (every screen but Last 10). */
export type StackedScreen = Exclude<ScreenName, 'last10'>;

const toMore = { href: '#/more', label: 'Back to More' };
/** The road trip's key is on the map, so that is where it leads back to. */
const toMap = { href: '#/map', label: 'Back to the map' };

// Last 10 is not here: it is a sheet over the deck, not a stacked screen.
export const SCREENS: Record<StackedScreen, ScreenSpec> = {
  more: { title: 'More', aside: 'Round the back' },
  map: { title: 'Signal map', aside: 'Tap a station to tune', casts: true },
  guide: { title: 'Guide', aside: 'Today, in your own time', casts: true },
  screensaver: { title: 'Screensaver', bare: true },
  status: { title: 'Status', back: toMore },
  knobs: { title: 'Round the back', back: toMore },
  road: { title: 'Road trip', aside: 'Touch and lean to ride', casts: true, back: toMap },
  saved: { title: 'Saved songs', back: toMore },
  changes: { title: WHAT_CHANGED },
};

/** The screen a route shows stacked over the deck, if any (Last 10 is a sheet, not a screen). */
export function stackedScreen(route: { name: string }): StackedScreen | null {
  return route.name in SCREENS ? (route.name as StackedScreen) : null;
}
