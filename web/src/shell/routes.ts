// Every hash route the page has. The shell declares them all now, so a feature session never
// edits the shell: it replaces the files in its own folder (src/features/<name>/).
//
//   #/                 the deck
//   #/more  #/status  #/saved  #/youtube  #/map  #/guide  #/screensaver
//   #/last10           Last 10 of the playing station;  #/last10/<slot>  of one station
//   #/bench            the bench (every piece in each state), #/bench/<id>, #/bench/all

export const SCREEN_NAMES = [
  'more',
  'status',
  'saved',
  'youtube',
  'map',
  'guide',
  'screensaver',
  'last10',
] as const;
export type ScreenName = (typeof SCREEN_NAMES)[number];

export type Route =
  | { name: 'deck' }
  | { name: 'last10'; slot?: string }
  | { name: Exclude<ScreenName, 'last10'> }
  | { name: 'bench'; id?: string };

/** `#/last10/7` -> { name: 'last10', slot: '7' }. An address nobody declared is the deck. */
export function parseHash(hash: string): Route {
  const [first = '', second] = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '');
  if (first === 'last10')
    return second ? { name: 'last10', slot: decodeURIComponent(second) } : { name: 'last10' };
  if (first === 'bench')
    return second ? { name: 'bench', id: decodeURIComponent(second) } : { name: 'bench' };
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
