// The station stories (#321): which stations have one, and who may see them. The words are in a file
// per station, loaded only when a paper with a story is opened; the longer text, with its sources,
// is in docs/station-stories/. Read by the Last 10 paper (features/last10).
import { CHOOSE } from './lines';
import type { Story } from './story';

export type { Story };

/**
 * THE SWITCH. The stories are on the Mac's page only until Miles has read them. To put them on the
 * public site too, make this `true` for both.
 *
 * Before you do: read "Read these by hand before they go public" in docs/station-stories/README.md.
 * And docs/station-stories/wwoz.md still asks for two checks against WWOZ's own site, its history and
 * its giving link.
 */
export const storiesShown = (publicSite: boolean): boolean => !publicSite;

const TEXTS: Readonly<Record<string, () => Promise<{ default: Story }>>> = {
  'KUTX 98.9': () => import('./kutx'),
  'WFMU 91.1': () => import('./wfmu'),
  'KEXP 90.3': () => import('./kexp'),
  'WWOZ 90.7': () => import('./wwoz'),
  'WFMT 98.7': () => import('./wfmt'),
  'WXYC 89.3': () => import('./wxyc'),
  'The Current': () => import('./the-current'),
  'WKCR 89.9': () => import('./wkcr'),
  'WUNC 91.5': () => import('./wunc'),
  'KXLU 88.9': () => import('./kxlu'),
  'WYEP 91.3': () => import('./wyep'),
  'WNCU 90.7': () => import('./wncu'),
  '104.5 Dave FM': () => import('./dave-fm'),
  'WMSE 91.7': () => import('./wmse'),
  'WXPN 88.5': () => import('./wxpn'),
  'KALX 90.7': () => import('./kalx'),
  'WNXP 91.1': () => import('./wnxp'),
  'The Drop 104.7': () => import('./the-drop'),
};

/** The line to choose by, or null for a station with no story. */
export const chooseLine = (station: string): string | null => CHOOSE[station] ?? null;

export async function loadStory(station: string): Promise<Story> {
  const text = TEXTS[station];
  if (!text) throw new Error(`No story for ${station}`);
  return (await text()).default;
}
