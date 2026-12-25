import { describe, expect, it } from 'vitest';
import { chooseLine, loadStory } from '.';
import { CHOOSE } from './lines';

// Nothing here reads the lineup: a station with no story shows the paper as it was, and a pull request
// that changes only onair/ does not run these checks before it is merged.
describe('station stories (#321)', () => {
  it.each(Object.keys(CHOOSE))('%s has a story under its own name', async (station) => {
    expect(chooseLine(station)).toBeTruthy();
    const story = await loadStory(station);
    expect(story.name).toBe(station);
    expect(story.parts.length).toBeGreaterThan(0);
    expect(story.links.length).toBeGreaterThan(0);
  });
});
