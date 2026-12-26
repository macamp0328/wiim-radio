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

/** The public site, asked by a visitor in a state. */
async function visit(state: string) {
  const set = sampleSet('hosted');
  set.now.state = state;
  const s = createSampleStore({ set, clock, ask: true });
  made.push(s.store);
  await s.store.getSnapshot().actions.refresh();
  const view = () => s.store.getSnapshot();
  return { ...s, view, local: () => view().stations.find((st) => st.slot === LOCAL_SLOT) };
}

const colorado = () => visit('CO');

describe('the local station', () => {
  it('is the last key, and nothing plays by itself', async () => {
    const s = await colorado();
    expect(s.view().stations.at(-1)).toMatchObject({ name: 'KCFR 90.1', city: 'NPR for Colorado' });
    expect(s.view().playing).toBeNull();
    expect(s.audio.log).toEqual([]);
  });

  it('plays, stays over the next answer, and stops', async () => {
    const s = await colorado();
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

  // A TV that plays one local station is asked by a phone in another state for that one (#334).
  it('loads the other stream when it is asked for another while one plays', async () => {
    const s = await colorado();
    await s.view().actions.play(LOCAL_SLOT);
    s.view().actions.holdLocal('KUHF 88.7');
    await s.view().actions.play(LOCAL_SLOT);
    expect(s.view().playing?.name).toBe('KUHF 88.7');
    expect(s.audio.log.join(' ')).toContain('houstonpublicmedia');
  });

  it('keeps no songs, and asks the server for none', async () => {
    const s = await colorado();
    await s.view().actions.loadHistory(LOCAL_SLOT);
    expect(s.view().history[LOCAL_SLOT]?.data?.entries).toEqual([]);
    expect(s.view().history[LOCAL_SLOT]?.error).toBeNull();
    expect(s.server.calls.join(' ')).not.toContain(`history/${LOCAL_SLOT}`);
  });

  it('is nowhere in a state with no station', async () => {
    const s = await visit('MS');
    expect(s.local()).toBeUndefined();
    expect(s.view().stations).toHaveLength(17);
  });

  it('can be held by name, for a TV somewhere else', async () => {
    const s = await visit('MS');
    s.view().actions.holdLocal('KCFR 90.1');
    expect(s.local()?.name).toBe('KCFR 90.1');
    s.view().actions.holdLocal('KUHF 88.7');
    expect(s.view().stations.filter((st) => st.slot === LOCAL_SLOT)).toHaveLength(1);
    s.view().actions.holdLocal('KEXP 90.3');
    expect(s.local()?.name).toBe('KUHF 88.7');
  });
});
