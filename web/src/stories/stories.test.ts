// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chooseLine, loadStory } from '.';

const lineup = [
  ...readFileSync(join(import.meta.dirname, '../../../onair/stations.py'), 'utf8').matchAll(
    /Station\(\d+, "([^"]+)"/g,
  ),
].map((m) => m[1] as string);

describe('station stories (#321)', () => {
  it('reads the lineup', () => {
    expect(lineup.length).toBeGreaterThanOrEqual(18);
  });

  // A new or renamed station shows the paper as it was until it is written.
  it.each(lineup)('%s has a line to choose by and a story under its own name', async (station) => {
    expect(chooseLine(station)).toBeTruthy();
    const story = await loadStory(station);
    expect(story.name).toBe(station);
    expect(story.parts.length).toBeGreaterThan(0);
    expect(story.links.length).toBeGreaterThan(0);
  });
});
