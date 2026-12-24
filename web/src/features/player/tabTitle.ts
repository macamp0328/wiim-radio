// What the browser tab and an installed app's window say (#254): the song first, so that a narrow
// tab still shows it, then the artist and the station. Never read out: a screen reader does not
// announce a title that changes.
import { useEffect } from 'react';
import { heldQuiet, isSong, type OnAir, SITE_NAME, type StationRow } from '../../api';
import { heardHue, useTabIcon } from './tabIcon';

/** What the title is worked out from. */
export type Heard = Pick<OnAir, 'place' | 'cast' | 'playing' | 'phone' | 'stations' | 'connection'>;

/**
 * The station that is heard: the house's while the house is chosen and plays, the TV's while this
 * phone casts, else this phone's.
 * A paused or failed stream is not heard.
 */
export function heard({ place, cast, playing, phone, stations }: Heard): StationRow | null {
  if (place === 'tv') return heldQuiet({ place, cast, phone }) ? null : playing;
  if (place === 'house' && playing) return playing;
  if (phone.status !== 'playing' && phone.status !== 'loading') return null;
  return stations.find((s) => s.slot === phone.slot) ?? null;
}

/**
 * "Song · Artist · Station". Where no song is on, or the feed is late, the programme or the show,
 * or the station alone. With a server that does not answer, the station alone: nothing else is sure.
 */
export function tabTitle(onAir: Heard): string {
  const st = heard(onAir);
  if (!st?.name) return SITE_NAME;
  const down = onAir.connection === 'down';
  let parts: (string | undefined)[];
  if (!down && !st.stale && isSong(st)) {
    parts = [st.title, st.artist];
  } else {
    // The schedule goes by the clock, so it holds while a feed is late; the feed's words do not.
    const onNow = st.on_now?.always ? undefined : st.on_now?.title;
    const fed = st.kind === 'programme' ? st.title : st.show;
    parts = [down ? undefined : (!st.stale && fed) || onNow];
  }
  return [...parts.filter((p) => p && p !== st.name), st.name].join(' · ');
}

/**
 * Keeps the document's title at that, and puts the site's name back when the page lets go. The
 * tab's icon goes with it (tabIcon.ts).
 */
export function useTabTitle(onAir: Heard): void {
  const title = tabTitle(onAir);
  useTabIcon(heardHue(heard(onAir)));
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = SITE_NAME;
    };
  }, [title]);
}
