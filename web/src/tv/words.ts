// What the TV's screen says where the screensaver's own words would not do: they speak to someone
// who can touch the screen, and here the remote is a phone (#334).
import type { OnAir, StationRow } from '../api';
import { SITE_NAME } from '../api/site';
import { shortName } from '../features/keys/what';
import type { TvLook } from '../features/screensaver';
import type { TvView } from './desk';

export function tvLook(
  view: TvView,
  { stations, locked }: Pick<OnAir, 'stations' | 'locked'>,
): TvLook {
  const station: StationRow | null = stations.find((s) => s.name && s.name === view.name) ?? null;
  const name = shortName(view.name ?? '');
  switch (view.status) {
    case 'playing':
      return { station };
    case 'tuning':
      // It was playing, and nobody chose anything: the picture stays, and the sign dims by itself.
      if (view.sounded) return { station };
      // A station the lineup does not have yet is on no key, so the screensaver would not know.
      return { station, title: 'Tuning in' };
    case 'lost':
      return { station, title: 'Signal lost', hint: 'Trying again' };
    case 'failed':
      return {
        station,
        title: view.sounded ? `${name} dropped out` : `${name} would not start`,
        hint: 'Pick another on your phone',
      };
    case 'paused':
      return { station, title: 'Paused', hint: 'Press Play on your phone' };
    case 'silent':
      if (view.left !== null) {
        return {
          station: null,
          title: `${shortName(view.left)} has left ${SITE_NAME}`,
          hint: 'Pick another on your phone',
        };
      }
      if (locked) return { station: null, title: `${SITE_NAME} is locked` };
      // With no stations yet the screensaver says "Loading", or that the site was not reached.
      return stations.length
        ? { station: null, title: 'Nothing on air', hint: 'Pick a station on your phone' }
        : { station: null };
  }
}
