// Coming back to the station this phone last had (#297): what is kept, and what a return does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nothingToStop } from '../features/bottom-keys/nothingToStop';
import { readLight } from '../features/light/state';
import { heardHue } from '../features/player/tabIcon';
import { heard, tabTitle } from '../features/player/tabTitle';
import { createTuneMachine } from '../features/tuning/machine';
import { createSampleAudio } from './audio';
import { createClient } from './client';
import { ANSWER_MS, ASKING_MS, LAST_KEY, type Tabs } from './comeback';
import { BASE_NOW } from './fixtures/sets';
import { sounds } from './helpers';
import { takeReload } from './reload';
import { createSampleServer } from './sample';
import { SITE_NAME } from './site';
import { createStore, MODE_KEY, type Store } from './store';

const made: Store[] = [];
let hidden = false;

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.location.hash = '';
  window.sessionStorage.clear();
});

function device(start: Record<string, string> = {}) {
  const kept = new Map(Object.entries(start));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

/** Two tabs of one browser: what one says, the other hears. */
function pair(): [Tabs, Tabs] {
  const make = (other: () => Tabs): Tabs => ({
    onmessage: null,
    postMessage: (data) =>
      queueMicrotask(() => other().onmessage?.({ data } as MessageEvent<string>)),
    close: () => {},
  });
  const tabs: [Tabs, Tabs] = [make(() => tabs[1]), make(() => tabs[0])];
  return tabs;
}

const last = (name: string, as = 'on') => ({ [LAST_KEY]: JSON.stringify({ name, as }) });

interface Opening {
  set?: 'hosted' | 'stopped';
  storage?: Parameters<typeof createStore>[0]['storage'];
  sound?: 'play' | 'hold' | 'fail';
  reloaded?: boolean;
  tabs?: Tabs;
  locked?: boolean;
}

/** A page as it is opened: a new store on the sample server, asked for its first answer. */
async function open(over: Opening = {}) {
  const server = createSampleServer({ set: over.set ?? 'hosted', clock: () => BASE_NOW });
  const audio = createSampleAudio({ start: over.sound ?? 'play' });
  let locked = over.locked ?? false;
  /** What the page told the server it was listening to. */
  const counts: string[] = [];
  const client = createClient({
    fetch: async (input, init) => {
      const url = String(input);
      const listening = new Headers(init?.headers).get('X-Listening');
      if (listening) counts.push(listening);
      if (locked && url.startsWith('/api/now')) {
        return new Response('{"ok":false,"locked":true}', {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return server.fetch(input, init);
    },
  });
  const tabs: Tabs = over.tabs ?? {
    onmessage: null,
    postMessage: () => {},
    close: () => {},
  };
  const store = createStore({
    client,
    audio,
    storage: over.storage === undefined ? device() : over.storage,
    reloaded: over.reloaded,
    tabs,
    poll: false,
    clock: () => BASE_NOW,
  });
  made.push(store);
  const view = () => store.getSnapshot();
  const settled = () => vi.advanceTimersByTimeAsync(ANSWER_MS + ASKING_MS);
  await view().actions.refresh();
  await settled();
  const plays = () => audio.log.filter((line) => line.startsWith('play '));
  const slotOf = (name: string) => view().stations.find((s) => s.name === name)?.slot;
  const unlock = () => {
    locked = false;
  };
  return { store, audio, view, plays, slotOf, settled, counts, unlock, server };
}

const silent = (view: () => ReturnType<Store['getSnapshot']>) => {
  expect(view().phoneLive).toBe(false);
  expect(view().stations.some((s) => s.tuning)).toBe(false);
  expect(view().toast).toBeNull();
};

describe('what the device keeps', () => {
  it('keeps the station by name, and whether it was sounding', async () => {
    const storage = device();
    const page = await open({ storage });
    const read = () => JSON.parse(storage.kept.get(LAST_KEY) ?? 'null');
    const slot = page.slotOf('KEXP 90.3') as number;
    await page.view().actions.play(slot);
    expect(read()).toEqual({ name: 'KEXP 90.3', as: 'on' });
    page.view().actions.pausePhone();
    expect(read()).toEqual({ name: 'KEXP 90.3', as: 'paused' });
    await page.view().actions.resumePhone();
    expect(read()).toEqual({ name: 'KEXP 90.3', as: 'on' });
    await page.view().actions.stop();
    expect(read()).toEqual({ name: 'KEXP 90.3', as: 'stopped' });
  });

  it('keeps nothing of what plays in the house', async () => {
    const storage = device();
    const page = await open({ storage, set: 'stopped' });
    await page.view().actions.play(page.view().stations[0]?.slot as number);
    await page.view().actions.stop();
    expect(storage.kept.has(LAST_KEY)).toBe(false);
  });
});

describe('coming back', () => {
  it('plays the station again', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')) });
    expect(page.plays()).toHaveLength(1);
    expect(page.view().phone).toEqual({ slot: page.slotOf('KEXP 90.3'), status: 'playing' });
  });

  it('says it is listening only once it really plays', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), sound: 'hold' });
    expect(page.view().phone.status).toBe('loading');
    expect(page.counts).toEqual([]);
    page.audio.emit('playing');
    await page.settled();
    expect(page.counts).toHaveLength(1);
  });

  it('waits one tap away where the browser refuses, with no word of it', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), sound: 'fail' });
    const slot = page.slotOf('KEXP 90.3') as number;
    expect(page.plays()).toHaveLength(1);
    expect(page.view().phone).toEqual({ slot, status: 'paused', ready: true });
    silent(page.view);
    expect(page.counts).toEqual([]);
    // The tap: this pretend speaker keeps refusing, but it is asked again.
    await page.view().actions.play(slot);
    expect(page.plays()).toHaveLength(2);
  });

  it('says silence on the sign, the tab and its icon after a refusal', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), sound: 'fail' });
    expect(readLight(page.view()).state).toBe('dark');
    expect(tabTitle(page.view())).toBe(SITE_NAME);
    expect(heardHue(heard(page.view()))).toBeUndefined();
  });

  it('still wants sound next time after a refusal', async () => {
    const storage = device(last('KEXP 90.3'));
    await open({ storage, sound: 'fail' });
    expect(storage.kept.get(LAST_KEY)).toBe(last('KEXP 90.3')[LAST_KEY]);
  });

  it('stays stopped after Stop, and still knows the station', async () => {
    const page = await open({ storage: device(last('KEXP 90.3', 'stopped')) });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone).toEqual({ slot: null, status: 'stopped' });
    expect(page.view().last).toBe('KEXP 90.3');
  });

  it('is held again after a pause', async () => {
    const page = await open({ storage: device(last('KEXP 90.3', 'paused')) });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone.status).toBe('paused');
    expect(page.view().playing?.ready).toBe(true);
  });

  it('starts nothing after the page loaded itself again', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), reloaded: true });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone.status).toBe('paused');
  });

  it('reads the note of its own reload once', async () => {
    window.sessionStorage.setItem('fresh-reload', '1');
    const page = await open({ storage: device(last('KEXP 90.3')) });
    expect(page.plays()).toEqual([]);
    expect(takeReload()).toBe(false);
  });

  it('starts nothing for someone who chose House', async () => {
    const storage = device({ ...last('KEXP 90.3'), [MODE_KEY]: 'house' });
    const page = await open({ storage, set: 'stopped' });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone).toEqual({ slot: null, status: 'stopped' });
    page.view().actions.setMode('phone');
    await page.view().actions.refresh();
    expect(page.plays()).toEqual([]);
  });

  it('plays for someone in the house who chose This phone', async () => {
    const storage = device({ ...last('KEXP 90.3'), [MODE_KEY]: 'device' });
    const page = await open({ storage, set: 'stopped' });
    expect(page.plays()).toHaveLength(1);
  });

  it('starts nothing behind the password, and plays once they are in', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), locked: true });
    expect(page.view().locked).toBe(true);
    expect(page.plays()).toEqual([]);
    page.unlock();
    await page.view().actions.refresh();
    await page.settled();
    expect(page.plays()).toHaveLength(1);
  });

  it('waits until a hidden page is looked at', async () => {
    hidden = true;
    const page = await open({ storage: device(last('KEXP 90.3')) });
    expect(page.plays()).toEqual([]);
    hidden = false;
    await page.view().actions.refresh();
    await page.settled();
    expect(page.plays()).toHaveLength(1);
  });

  it('does not join a second tab to one that is sounding', async () => {
    const [one, two] = pair();
    const first = await open({ storage: device(last('KEXP 90.3')), tabs: one });
    expect(first.plays()).toHaveLength(1);
    const second = await open({ storage: device(last('KEXP 90.3')), tabs: two });
    expect(second.plays()).toEqual([]);
    expect(second.view().phone.status).toBe('paused');
  });

  it('joins when the other tab is quiet', async () => {
    const [one, two] = pair();
    const first = await open({ storage: device(last('KEXP 90.3', 'stopped')), tabs: one });
    expect(first.plays()).toEqual([]);
    const second = await open({ storage: device(last('KEXP 90.3')), tabs: two });
    expect(second.plays()).toHaveLength(1);
  });

  it('starts nothing under a link that names a station', async () => {
    window.location.hash = '#/last10/3';
    const page = await open({ storage: device(last('KEXP 90.3')) });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone.status).toBe('paused');
  });

  it('forgets a station that has left, without a word', async () => {
    const storage = device(last('Radio Gone'));
    const page = await open({ storage });
    expect(page.plays()).toEqual([]);
    expect(page.view().phone.slot).toBeNull();
    expect(storage.kept.get(LAST_KEY)).toBe('');
    silent(page.view);
  });

  it('leaves a first visit as it was', async () => {
    const page = await open();
    expect(page.plays()).toEqual([]);
    expect(page.view().phone).toEqual({ slot: null, status: 'stopped' });
    expect(page.view().last).toBeNull();
  });

  it.each(['not json', '{"name":7}', 'null'])('ignores what it did not write: %s', async (text) => {
    const page = await open({ storage: device({ [LAST_KEY]: text }) });
    expect(page.view().phone.slot).toBeNull();
  });

  it.each([
    ['no storage', null],
    [
      'storage that refuses',
      {
        getItem: () => {
          throw new Error('refused');
        },
        setItem: () => {
          throw new Error('refused');
        },
      },
    ],
  ])('is none the worse for %s', async (_name, storage) => {
    const page = await open({ storage });
    await page.view().actions.play(page.view().stations[0]?.slot as number);
    await page.view().actions.stop();
    expect(page.view().phone.status).toBe('stopped');
  });

  it('gives way to a tap made before it could try', async () => {
    hidden = true;
    const page = await open({ storage: device(last('KEXP 90.3')) });
    await page.view().actions.play(page.slotOf('WYEP 91.3') as number);
    hidden = false;
    await page.view().actions.refresh();
    expect(page.view().phone.slot).toBe(page.slotOf('WYEP 91.3'));
  });
});

describe('a station that waits for its tap', () => {
  it('is drawn as playing nowhere', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), sound: 'fail' });
    const held = page.view().playing;
    expect(held && sounds(held)).toBe(false);
  });
});

describe('Stop beside the Play of a silent station', () => {
  it('is faded while it waits, and a press lets it go', async () => {
    const page = await open({ storage: device(last('KEXP 90.3')), sound: 'fail' });
    expect(nothingToStop(page.view())).toBe(true);
    await page.view().actions.stop();
    expect(page.view().phone).toEqual({ slot: null, status: 'stopped' });
  });

  it('is faded at a pause, and lit again once the stream is asked for', async () => {
    const page = await open({ sound: 'hold' });
    await page.view().actions.play(page.view().stations[0]?.slot as number);
    expect(nothingToStop(page.view())).toBe(false);
    page.view().actions.pausePhone();
    expect(nothingToStop(page.view())).toBe(true);
    await page.view().actions.resumePhone();
    expect(nothingToStop(page.view())).toBe(false);
  });

  it('is left as it was in the house', async () => {
    const page = await open({ set: 'stopped', sound: 'hold' });
    page.view().actions.setMode('phone');
    await page.view().actions.play(page.view().stations[0]?.slot as number);
    page.view().actions.pausePhone();
    page.view().actions.setMode('house');
    expect(page.view().canStop).toBe(false);
    await page.view().actions.play(page.view().stations[1]?.slot as number);
    expect(nothingToStop(page.view())).toBe(false);
  });
});

describe('a lineup that changes under a page that came back', () => {
  /** Two stations trade keys, as when slots change owners. */
  function swap(stations: { name: string; slot: number }[], a: string, b: string) {
    const one = stations.find((s) => s.name === a);
    const two = stations.find((s) => s.name === b);
    if (!one || !two) throw new Error('no such station');
    [one.slot, two.slot] = [two.slot, one.slot];
    stations.sort((x, y) => x.slot - y.slot);
  }

  it('moves the waiting station with its name', async () => {
    const storage = device(last('KEXP 90.3'));
    const page = await open({ storage, sound: 'fail' });
    const was = page.slotOf('KEXP 90.3');
    swap(page.server.state.now.stations, 'KEXP 90.3', 'WYEP 91.3');
    await page.view().actions.refresh();
    const now = page.slotOf('KEXP 90.3');
    expect(now).not.toBe(was);
    expect(page.view().phone).toEqual({ slot: now, status: 'paused', ready: true });
    expect(storage.kept.get(LAST_KEY)).toBe(last('KEXP 90.3')[LAST_KEY]);
    await page.view().actions.stop();
    expect(storage.kept.get(LAST_KEY)).toBe(last('KEXP 90.3', 'stopped')[LAST_KEY]);
  });

  it('keeps naming a stopped one', async () => {
    const page = await open({ storage: device(last('KEXP 90.3', 'stopped')) });
    swap(page.server.state.now.stations, 'KEXP 90.3', 'WYEP 91.3');
    await page.view().actions.refresh();
    expect(page.view().last).toBe('KEXP 90.3');
  });
});

describe('a Stop pressed in another tab', () => {
  it('holds in a tab that was opened behind it', async () => {
    hidden = true;
    const storage = device(last('KEXP 90.3'));
    const page = await open({ storage });
    storage.setItem(LAST_KEY, last('KEXP 90.3', 'stopped')[LAST_KEY] as string);
    hidden = false;
    await page.view().actions.refresh();
    await page.settled();
    expect(page.plays()).toEqual([]);
    expect(page.view().last).toBe('KEXP 90.3');
  });
});

describe('the first tap on a waiting station', () => {
  it('tunes in like any other', async () => {
    const page = await open({ storage: device(last('KEXP 90.3', 'paused')), sound: 'hold' });
    const machine = createTuneMachine();
    page.store.subscribe(() => machine.see(page.view()));
    machine.see(page.view());
    expect(machine.get().phase).toBe('idle');
    await page.view().actions.play(page.slotOf('KEXP 90.3') as number);
    expect(machine.get().phase).toBe('tuning');
  });
});
