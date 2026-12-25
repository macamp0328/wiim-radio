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
 * Before you do: docs/station-stories/wwoz.md still asks for two checks by hand against WWOZ's own
 * site, its history and its giving link.
 */
export const storiesShown = (publicSite: boolean): boolean => !publicSite;

const TEXTS: Readonly<Record<string, () => Promise<{ default: Story }>>> = {
  'WFMU 91.1': () => import('./wfmu'),
  'WWOZ 90.7': () => import('./wwoz'),
};

/** The line to choose by, or null for a station with no story. */
export const chooseLine = (station: string): string | null => CHOOSE[station] ?? null;

export async function loadStory(station: string): Promise<Story> {
  const text = TEXTS[station];
  if (!text) throw new Error(`No story for ${station}`);
  return (await text()).default;
}
