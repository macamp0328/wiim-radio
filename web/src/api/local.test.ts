// The local NPR station (#38) in the store: from the first answer to Stop, coming back and the TV.
import { afterEach, describe, expect, it } from 'vitest';
import { BASE_NOW, sampleSet } from './fixtures/sets';
import { LOCAL_SLOT } from './local/pick';
import { createSampleStore } from './sampleStore';
import type { Store } from './store';

const clock = () => BASE_NOW;
const made: Store[] = [];
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
});

/** The public site, asked by a visitor near a city. */
async function visit(lat: number, lon: number, city: string) {
  const set = sampleSet('hosted');
  set.now.listener = { lat, lon, city };
  const s = createSampleStore({ set, clock, ask: true });
  made.push(s.store);
  await s.store.getSnapshot().actions.refresh();
  const view = () => s.store.getSnapshot();
  return { ...s, view, local: () => view().stations.find((st) => st.slot === LOCAL_SLOT) };
}

const denver = () => visit(39.7, -105.0, 'Denver');

describe('the local station', () => {
  it('is the last key, and nothing plays by itself', async () => {
    const s = await denver();
    expect(s.view().stations.at(-1)).toMatchObject({ name: 'KCFR 90.1', city: 'NPR near Denver' });
    expect(s.view().playing).toBeNull();
    expect(s.audio.log).toEqual([]);
  });

  it('plays, stays over the next answer, and stops', async () => {
    const s = await denver();
    await s.view().actions.play(LOCAL_SLOT);
    expect(s.view().playing?.name).toBe('KCFR 90.1');
    expect(s.view().canStop).toBe(true);
    await s.view().actions.refresh();
    expect(s.view().playing?.name).toBe('KCFR 90.1');
    expect(s.view().toast).toBeNull();
    await s.view().actions.stop();
    expect(s.view().playing).toBeNull();
    expect(s.local()).toBeDefined();
  });

  it('keeps no songs, and asks the server for none', async () => {
    const s = await denver();
    await s.view().actions.loadHistory(LOCAL_SLOT);
    expect(s.view().history[LOCAL_SLOT]?.data?.entries).toEqual([]);
    expect(s.view().history[LOCAL_SLOT]?.error).toBeNull();
    expect(s.server.calls.join(' ')).not.toContain(`history/${LOCAL_SLOT}`);
  });

  it('is nowhere where no station reaches', async () => {
    const s = await visit(39.5, -116.0, 'Eureka');
    expect(s.local()).toBeUndefined();
    expect(s.view().stations).toHaveLength(17);
  });

  it('can be held by name, for a TV somewhere else', async () => {
    const s = await visit(39.5, -116.0, 'Eureka');
    s.view().actions.holdLocal('KCFR 90.1');
    expect(s.local()?.name).toBe('KCFR 90.1');
    s.view().actions.holdLocal('KUT 90.5');
    expect(s.view().stations.filter((st) => st.slot === LOCAL_SLOT)).toHaveLength(1);
    s.view().actions.holdLocal('KEXP 90.3');
    expect(s.local()?.name).toBe('KUT 90.5');
  });
});
