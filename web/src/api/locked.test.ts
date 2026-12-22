import { describe, expect, it } from 'vitest';
import { createSampleAudio } from './audio';
import { createClient, type Fetch } from './client';
import { createSampleServer } from './sample';
import { createSampleStore } from './sampleStore';
import { createStore } from './store';

/** The hosted sample server behind a gate that `gate.open` controls. */
function hosted() {
  const server = createSampleServer({ set: 'hosted' });
  const gate = { open: false, login: 200, down: false, asked: async () => {} };
  const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const fetch: Fetch = async (path, init) => {
    if (gate.down) throw new TypeError('no network');
    if (path === '/api/auth/login') {
      if (gate.login === 200) gate.open = true;
      return say(gate.login, { ok: gate.login === 200 });
    }
    if (path === '/api/now') await gate.asked();
    return gate.open
      ? server.fetch(path, init)
      : say(401, { ok: false, error: 'The password is needed' });
  };
  const audio = createSampleAudio();
  const store = createStore({ client: createClient({ fetch }), audio, storage: null, poll: false });
  return { gate, store, view: () => store.getSnapshot() };
}

describe('a hosted site that wants its password', () => {
  it('is locked by a 401, which is not a server that is down', async () => {
    const { view } = hosted();
    expect(view().locked).toBe(false);
    await view().actions.refresh();
    await view().actions.refresh();
    expect(view()).toMatchObject({ locked: true, stations: [] });
    expect(view().connection).not.toBe('down');
  });

  it('is known for the public site from the lock alone, before any answer from the house', async () => {
    const { view } = hosted();
    await view().actions.refresh();
    expect(view()).toMatchObject({ locked: true, inHouse: false, publicSite: true, mode: 'phone' });
  });

  it('keeps the slot and colours of the sleeping keys, and wakes the same rows', async () => {
    const { store } = createSampleStore({ set: 'locked' });
    const view = () => store.getSnapshot();
    await view().actions.refresh();
    const asleep = view().stations;
    expect(view()).toMatchObject({ locked: true, ready: true, playing: null });
    expect(asleep.length).toBeGreaterThan(0);
    for (const st of asleep) {
      expect(st.look).toBeTruthy();
      expect([st.name, st.url, st.city, st.title, st.canPlay]).toEqual([
        '',
        '',
        '',
        undefined,
        false,
      ]);
    }
    expect(await view().actions.unlock('right')).toBe('in');
    const paint = (rows: typeof asleep) =>
      rows.map((st) => [st.slot, st.look?.hue, st.look?.lightness]);
    expect(paint(view().stations)).toEqual(paint(asleep));
    expect(view().stations.every((st) => st.name && (st.title || st.show || st.on_now))).toBe(true);
  });

  it('opens with the right password and has the stations at once', async () => {
    const { view } = hosted();
    await view().actions.refresh();
    expect(await view().actions.unlock('right')).toBe('in');
    expect(view().locked).toBe(false);
    expect(view().stations.length).toBeGreaterThan(0);
  });

  it('is in with the right password when another ask overtakes its own', async () => {
    const { gate, store, view } = hosted();
    await view().actions.refresh();
    let overtaken = false;
    // While the first answer after the login is on its way the poll asks too, and that one is slower.
    gate.asked = async () => {
      if (!gate.open) return;
      if (overtaken) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return;
      }
      overtaken = true;
      void store.getSnapshot().actions.refresh();
    };
    expect(await view().actions.unlock('right')).toBe('in');
    expect(overtaken).toBe(true);
    expect(view().locked).toBe(false);
  });

  it('says there is no connection when the login worked and the answer after it did not come', async () => {
    const { gate, view } = hosted();
    await view().actions.refresh();
    gate.asked = async () => {
      if (gate.open) throw new TypeError('no network');
    };
    expect(await view().actions.unlock('right')).toBe('offline');
    gate.asked = async () => {};
    await view().actions.refresh(); // the next poll
    expect(view().locked).toBe(false);
  });

  it('says what went wrong and stays locked', async () => {
    const { gate, view } = hosted();
    await view().actions.refresh();
    for (const [status, said] of [
      [401, 'wrong'],
      [429, 'later'],
      [500, 'later'],
    ] as const) {
      gate.login = status;
      expect(await view().actions.unlock('x')).toBe(said);
    }
    gate.down = true;
    expect(await view().actions.unlock('x')).toBe('offline');
    expect(view().locked).toBe(true);
  });

  it('keeps the music on when the session runs out, whichever request finds out', async () => {
    const { gate, store, view } = hosted();
    gate.open = true;
    await view().actions.refresh();
    const slot = view().stations[0]?.slot ?? 0;
    await view().actions.play(slot);
    gate.open = false;
    await view().actions.loadGuide();
    await expect.poll(() => view().locked).toBe(true);
    expect(view()).toMatchObject({ playingSlot: slot, phoneLive: true, toast: null });
    expect(view()).toMatchObject({ inHouse: false, publicSite: true });
    store.destroy();
  });
});
