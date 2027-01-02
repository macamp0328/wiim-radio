// Every hash route the page has. The shell declares them all now, so a feature session never
// edits the shell: it replaces the files in its own folder (src/features/<name>/).
//
//   #/                 the deck
//   #/more  #/status  #/saved  #/map  #/guide  #/screensaver  #/knobs
//   #/stations  #/changes
//   #/last10           Last 10 of the playing station;  #/last10/<slot>  of one station
//   #/bench            the bench (every piece in each state), #/bench/<id>, #/bench/all

export const SCREEN_NAMES = [
  'more',
  'status',
  'saved',
  'map',
  'guide',
  'screensaver',
  'knobs',
  'stations',
  'changes',
  'last10',
] as const;
export type ScreenName = (typeof SCREEN_NAMES)[number];

export type Route =
  | { name: 'deck' }
  | { name: 'last10'; slot?: string }
  | { name: Exclude<ScreenName, 'last10'> }
  | { name: 'bench'; id?: string };

/** The second part of an address. One that was cut short in a message ("%", "%ff") is none. */
function decoded(part: string | undefined): string | undefined {
  try {
    return part && decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

/** `#/last10/7` -> { name: 'last10', slot: '7' }. An address nobody declared is the deck. */
export function parseHash(hash: string): Route {
  const [first = '', rest] = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '');
  const second = decoded(rest);
  if (first === 'last10') return second ? { name: 'last10', slot: second } : { name: 'last10' };
  if (first === 'bench') return second ? { name: 'bench', id: second } : { name: 'bench' };
  // The YouTube Music set-up page is gone (#192). An old bookmark to it lands where the connection
  // shows now.
  if (first === 'youtube') return { name: 'saved' };
  const screen = SCREEN_NAMES.find((name) => name === first);
  if (screen && screen !== 'last10') return { name: screen };
  return { name: 'deck' };
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'deck':
      return '#/';
    case 'last10':
      return route.slot ? `#/last10/${encodeURIComponent(route.slot)}` : '#/last10';
    case 'bench':
      return route.id ? `#/bench/${encodeURIComponent(route.id)}` : '#/bench';
    default:
      return `#/${route.name}`;
  }
}
