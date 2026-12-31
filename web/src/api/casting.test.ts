// Casting to a TV (#334) in the store: both ends together over a bad line, and what must never happen.
// No Google and no TV: the TV here is a small pretend one, and the line between them is made of timers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nothingToStop } from '../features/bottom-keys/nothingToStop';
import { readLight } from '../features/light/state';
import { tabTitle } from '../features/player/tabTitle';
import { createSampleAudio } from './audio';
import { CAST_KEY, CAST_TV_KEY, REJOIN_WITHIN_MS } from './casting';
import { ANSWER_MS, FIND_MS, FIRST_WORD_MS } from './castMachine';
import { type PhoneMessage, readPhoneMessage, type TvState } from './castMessages';
import { createSampleSender, type SampleSender } from './castSender';
import { createClient } from './client';
import { LAST_KEY, type Tabs } from './comeback';
import { BASE_NOW } from './fixtures/sets';
import { createSampleServer } from './sample';
import { SITE_NAME } from './site';
import { createStore, REFRESH_MS, type Store } from './store';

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
});

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const see = (visible: boolean) => {
  hidden = !visible;
  document.dispatchEvent(new Event('visibilitychange'));
};

function storage(start: Record<string, string> = {}) {
  const kept = new Map(Object.entries(start));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

// ---- the pretend TV ----

/** How messages get from one end to the other. */
type Line = (deliver: () => void) => void;
const good: Line = (deliver) => void setTimeout(deliver, 20);

/** It does what `castMessages.ts` asks of a TV, and no more. */
function pretendTv(options: { line?: Line; tunes?: () => TvState['status'] } = {}) {
  let line = options.line ?? good;
  const tunes = options.tunes ?? (() => 'playing' as const);
  let running = false;
  let state: TvState;
  let tuning: ReturnType<typeof setTimeout> | undefined;
  const heard = new Set<string>();
  let hears: ((state: TvState) => void) | null = null;

  const tell = () => {
    const now = structuredClone(state);
    const to = hears;
    line(() => to?.(now));
  };
  const change = (patch: Partial<TvState>) => {
    state = { ...state, ...patch, rev: state.rev + 1 };
    tell();
  };
  const play = (name: string | null) => {
    clearTimeout(tuning);
    if (name === null) return { name, status: 'silent' as const };
    tuning = setTimeout(() => change({ status: tunes() }), 1500);
    return { name, status: 'tuning' as const };
  };

  return {
    open() {
      if (running) return;
      running = true;
      heard.clear();
      state = {
        type: 'state',
        v: 1,
        boot: Date.now(),
        rev: 0,
        name: null,
        status: 'silent',
        acks: {},
        others: false,
      };
    },
    close() {
      running = false;
      clearTimeout(tuning);
    },
    /** Null: nobody holds this end. */
    join(listener: ((state: TvState) => void) | null) {
      hears = listener;
    },
    take(raw: PhoneMessage) {
      if (!running) return;
      const message = readPhoneMessage(JSON.stringify(raw, (_, v) => v ?? undefined));
      if (!message) throw new Error('not a message');
      const { client } = message;
      if (!heard.has(client)) {
        heard.add(client);
        change({ acks: { [client]: 0, ...state.acks }, others: heard.size > 1 });
      }
      if (message.type === 'want' && message.n > (state.acks[client] ?? 0)) {
        const on = state.status === 'playing' || state.status === 'tuning';
        const same = message.name === state.name && (on || message.name === null);
        const acks = { ...state.acks, [client]: message.n };
        change({ acks, ...(same ? {} : play(message.name)) });
      } else tell();
    },
    /** Something at the TV's own side: its remote, or a stream that drops. */
    itself: change,
    get state() {
      return state;
    },
    get running() {
      return running;
    },
    setLine(next: Line) {
      line = next;
    },
    get line() {
      return line;
    },
  };
}
type PretendTv = ReturnType<typeof pretendTv>;

/** A sender that reaches the pretend TV, choosing it at once. */
function wire(tv: PretendTv, finds: () => boolean = () => true): SampleSender {
  const sender = createSampleSender({
    onSend: (message) => {
      if (joined) tv.line(() => tv.take(message));
    },
  });
  let joined: number | null = null;
  const join = (attempt: number) => {
    joined = attempt;
    tv.join((state) => sender.emit({ type: 'said', attempt, state }));
    sender.emit({ type: 'connected', attempt, tv: 'Den TV', session: 's1' });
  };
  return {
    ...sender,
    choose(attempt) {
      sender.choose(attempt);
      sender.emit({ type: 'listing', attempt });
      setTimeout(() => sender.emit({ type: 'chosen', attempt, tv: 'Den TV' }), 300);
      setTimeout(() => {
        tv.open();
        join(attempt);
      }, 900);
    },
    rejoin(attempt, session) {
      sender.rejoin(attempt, session);
      if (finds()) setTimeout(() => tv.running && join(attempt), 100);
    },
    leave(attempt, close) {
      sender.leave(attempt, close);
      if (joined !== attempt) return;
      joined = null;
      tv.join(null);
      if (close) tv.close();
    },
  };
}

// ---- the page ----

interface Opening {
  sender?: SampleSender;
  device?: ReturnType<typeof storage>;
  tab?: ReturnType<typeof storage>;
  sound?: 'play' | 'hold' | 'fail';
  set?: 'hosted' | 'stopped';
  cast?: boolean;
  /** The visitor's state, as the public site says it (#38). */
  state?: string;
  poll?: boolean;
  tabs?: Tabs;
}

async function page(over: Opening = {}) {
  const sender = over.sender ?? createSampleSender();
  const device = over.device ?? storage();
  const tab = over.tab ?? storage();
  const audio = createSampleAudio({ start: over.sound });
  const server = createSampleServer({ set: over.set ?? 'hosted', clock: () => BASE_NOW });
  /** Stations taken out of the lineup. */
  const gone = new Set<string>();
  let locked = false;
  let asked = 0;
  const client = createClient({
    fetch: async (input, init) => {
      if (!String(input).startsWith('/api/now')) return server.fetch(input, init);
      asked++;
      if (locked) {
        return new Response('{"ok":false,"locked":true}', {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const answer = await (await server.fetch(input, init)).json();
      const stations = answer.stations.filter((s: { name: string }) => !gone.has(s.name));
      return Response.json({ ...answer, stations, ...(over.state ? { state: over.state } : {}) });
    },
  });
  const store = createStore({
    client,
    audio,
    storage: device,
    tabs: over.tabs ?? { onmessage: null, postMessage: () => {}, close: () => {} },
    poll: over.poll ?? false,
    clock: () => BASE_NOW,
    ...(over.cast === false ? {} : { cast: { sender, tabStorage: tab } }),
  });
  made.push(store);
  store.subscribe(() => {});
  await wait(1000);
  const view = () => store.getSnapshot();
  const slot = (name: string) => view().stations.find((s) => s.name.startsWith(name))?.slot ?? -1;
  return {
    view,
    audio,
    sender,
    device,
    tab,
    gone,
    asked: () => asked,
    lock: () => {
      locked = true;
      return view().actions.refresh();
    },
    play: (name: string) => view().actions.play(slot(name)),
    stop: () => view().actions.stop(),
    tap: () => view().actions.castTap(),
    plays: () => audio.log.filter((line) => line.startsWith('play ')).length,
    kept: () => JSON.parse(device.kept.get(LAST_KEY) || 'null'),
    close: () => {
      made.splice(made.indexOf(store), 1);
      store.destroy();
    },
  };
}

const KEXP = 'KEXP 90.3';

/** A page that casts KEXP, or nothing yet. */
async function casting(name: string | null = 'KEXP', over: Opening = {}) {
  const tv = pretendTv();
  const p = await page({ sender: wire(tv), ...over });
  if (name) await p.play(name);
  await wait(100);
  p.tap();
  await wait(4000);
  expect(p.view().place).toBe('tv');
  return { ...p, tv };
}

describe('casting, on a good line', () => {
  it('moves the sound, and the phone plays until the TV does', async () => {
    const tv = pretendTv();
    const p = await page({ sender: wire(tv) });
    await p.play('KEXP');
    await wait(100);
    p.tap();
    expect(p.view().cast.phase).toBe('opening');
    await wait(400);
    expect(p.view().cast).toMatchObject({ phase: 'connecting', tv: 'Den TV' });
    await wait(700);
    expect(p.view()).toMatchObject({ place: 'phone', phoneLive: true, cast: { phase: 'moving' } });
    expect(p.audio.log).not.toContain('stop');
    await wait(3000);
    expect(p.view()).toMatchObject({
      place: 'tv',
      phoneLive: false,
      phone: { slot: null },
      playing: { name: KEXP, playing: true, tuning: false },
      canStop: true,
      cast: { phase: 'on', status: 'playing' },
    });
    expect(p.audio.log.at(-1)).toBe('stop');
  });

  // Another phone, in another state, may have asked the TV for its own local station (#38).
  it('gives the TV’s local station a key, though this phone has none, and keeps it', async () => {
    const p = await casting();
    p.tv.itself({ name: 'KCFR 90.1', status: 'playing' });
    await wait(50);
    expect(p.view().playing).toMatchObject({ name: 'KCFR 90.1', playing: true });
    p.gone.add('WFMU 91.1'); // a new lineup, which must not take it off the TV
    await p.view().actions.refresh();
    await wait(50);
    expect(p.view().playing?.name).toBe('KCFR 90.1');
    expect(p.tv.state.name).toBe('KCFR 90.1');
  });

  // WUNC is a key and North Carolina's local station both: it must not take this phone's own (#38).
  it('keeps this phone’s local key while the TV plays one that is on a key', async () => {
    const p = await casting('KEXP', { state: 'CO' });
    const names = () => p.view().stations.map((s) => s.name);
    expect(names()).toContain('KCFR 90.1');
    await p.play('WUNC');
    await wait(3000);
    await p.view().actions.refresh();
    await wait(50);
    expect(p.view().playing?.name).toBe('WUNC 91.5');
    expect(names()).toContain('KCFR 90.1');
  });

  it('a key tunes the TV and Stop silences it, and the phone makes no sound', async () => {
    const p = await casting();
    const before = p.plays();
    await p.play('WFMU');
    expect(p.view().stations.find((s) => s.tuning)?.name).toContain('WFMU');
    await wait(3000);
    expect(p.tv.state).toMatchObject({ status: 'playing', name: p.view().playing?.name });
    await p.stop();
    expect(p.view()).toMatchObject({ playing: null, canStop: false, place: 'tv' });
    await wait(500);
    expect(p.tv.state.status).toBe('silent');
    expect(p.tv.running).toBe(true); // the screen stays
    expect(p.plays()).toBe(before);
  });

  it('of ten quick changes the last one plays', async () => {
    const p = await casting();
    const names = p.view().stations.slice(0, 10);
    for (const { slot } of names) {
      void p.view().actions.play(slot);
      await wait(60);
    }
    await wait(3000);
    expect(p.tv.state).toMatchObject({ name: names[9]?.name, status: 'playing' });
    expect(p.view().playing?.name).toBe(names[9]?.name);
  });

  it('letting go leaves the station here, held and silent', async () => {
    const p = await casting();
    const before = p.plays();
    p.tap();
    await wait(1000);
    expect(p.tv.running).toBe(false);
    expect(p.view()).toMatchObject({
      place: 'phone',
      cast: { phase: 'off' },
      phone: { status: 'paused' },
      playing: { name: KEXP },
    });
    expect(p.plays()).toBe(before);
    await p.view().actions.resumePhone(); // Play is one tap away
    expect(p.plays()).toBe(before + 1);
  });

  it('ended from the TV, it is held the same way, and says why', async () => {
    const p = await casting();
    p.tv.close();
    p.sender.emit({ type: 'ended', attempt: 1 });
    // `wire` hands the pretend sender's own `emit` on, so this is what Google would say.
    expect(p.view()).toMatchObject({
      cast: { phase: 'off', note: { kind: 'stopped', tv: 'Den TV' } },
      phone: { status: 'paused' },
    });
  });

  it('paused by the remote, the deck offers Play and is not heard', async () => {
    const p = await casting();
    p.tv.itself({ status: 'paused' });
    await wait(50);
    const v = p.view();
    expect(readLight(v).say).toBe(`Paused: ${KEXP}`);
    expect(tabTitle(v)).toBe(SITE_NAME);
    expect(nothingToStop(v)).toBe(true);
    await v.actions.resumePhone();
    await wait(3000);
    expect(p.tv.state.status).toBe('playing');
  });

  it('a call on the phone in the middle of the move leaves the TV to it', async () => {
    const tv = pretendTv();
    const p = await page({ sender: wire(tv) });
    await p.play('KEXP');
    p.tap();
    await wait(1200);
    expect(p.view().cast.phase).toBe('moving');
    p.audio.emit('paused');
    expect(p.view()).toMatchObject({ place: 'tv', cast: { status: 'tuning' }, phoneLive: false });
    await wait(3000);
    expect(tv.state.status).toBe('playing');
  });

  it('a station the TV cannot play goes on here', async () => {
    const tv = pretendTv({ tunes: () => 'failed' });
    const p = await page({ sender: wire(tv) });
    await p.play('KEXP');
    p.tap();
    await wait(4000);
    expect(p.view()).toMatchObject({
      place: 'phone',
      phoneLive: true,
      cast: { note: { kind: 'could-not-play', station: KEXP } },
    });
    expect(p.audio.log).not.toContain('stop');
    expect(p.kept().as).toBe('on');
  });

  it('takes a station off the TV that leaves the lineup', async () => {
    const p = await casting();
    p.gone.add(KEXP);
    await p.view().actions.refresh();
    expect(p.view()).toMatchObject({
      playing: null,
      toast: { message: `${KEXP} has left On Air` },
    });
    await wait(500);
    expect(p.tv.state.status).toBe('silent');
  });

  it('goes on asking for news while the page is hidden', async () => {
    const p = await casting('KEXP', { poll: true });
    see(false);
    const before = p.asked();
    await wait(3 * REFRESH_MS);
    expect(p.asked()).toBeGreaterThan(before);
  });

  it('sleeps and wakes with the last picture up, and carries on', async () => {
    const p = await casting();
    see(false);
    p.tv.setLine(() => {}); // nothing gets through to a sleeping phone
    await wait(30 * 60_000);
    expect(p.view()).toMatchObject({ place: 'tv', playing: { name: KEXP } });
    p.tv.setLine(good);
    see(true);
    await wait(500);
    expect(p.view().cast).toMatchObject({ phase: 'on', status: 'playing' });
  });

  it('comes back from the background to a TV that takes a few tries to find', async () => {
    const tv = pretendTv();
    let tries = 0;
    const sender = wire(tv, () => ++tries > 4);
    const p = await casting('KEXP', { sender });
    see(false);
    sender.emit({ type: 'lost', attempt: 1 }); // Android took the line away
    await wait(60_000);
    expect(p.view().place).toBe('tv');
    see(true);
    await wait(2000);
    expect(p.view().cast.phase).toBe('reconnecting');
    await wait(15_000);
    expect(p.view().cast).toMatchObject({ phase: 'on', status: 'playing' });
    const found = tries;
    await wait(60_000);
    expect(tries).toBe(found); // and then it stops looking
  });

  it('a TV that is gone is given up, with the last tapped station held', async () => {
    const p = await casting();
    p.tv.close();
    const before = p.plays();
    await p.play('WFMU');
    await wait(ANSWER_MS + 100);
    expect(p.view().cast.phase).toBe('reconnecting');
    await wait(FIND_MS);
    expect(p.view()).toMatchObject({
      place: 'phone',
      cast: { phase: 'off', note: { kind: 'unreachable' } },
      phone: { status: 'paused' },
    });
    expect(p.view().playing?.name).toContain('WFMU');
    expect(p.plays()).toBe(before);
  });
});

// ---- what must never happen ----

describe('regressions', () => {
  it('asks Google for nothing before the tap', async () => {
    const p = await page();
    await p.play('KEXP');
    await p.stop();
    see(false);
    see(true);
    await wait(10 * 60_000);
    expect(p.sender.log).toEqual([]);
    p.tap();
    expect(p.sender.log).toEqual(['choose 1']);
  });

  it('a page opened again after casting starts no sound', async () => {
    const first = await casting();
    expect(first.kept()).toEqual({ name: KEXP, as: 'paused' });
    first.close(); // the tab, and its own notes with it
    const next = await page({ device: first.device });
    expect(next.plays()).toBe(0);
    expect(next.view()).toMatchObject({
      phone: { status: 'paused', ready: true },
      cast: { phase: 'off', note: { kind: 'last', tv: 'Den TV' } },
    });
    expect(next.sender.log).toEqual([]);
  });

  it('nor one closed in the middle of the move', async () => {
    const first = await page({ sender: wire(pretendTv()) });
    await first.play('KEXP');
    first.tap();
    await wait(1200);
    expect(first.view().cast.phase).toBe('moving');
    first.audio.emit('playing'); // a hiccup that passes must not undo it
    first.close();
    expect((await page({ device: first.device })).plays()).toBe(0);
  });

  it('nor one opened after Stop on the TV', async () => {
    const first = await casting();
    await first.stop();
    first.close();
    const next = await page({ device: first.device });
    expect(next.plays()).toBe(0);
    expect(next.view()).toMatchObject({ playing: null, last: KEXP });
  });

  it('a reload in the same tab finds its TV again, silently', async () => {
    const first = await casting();
    await first.play('WFMU');
    await wait(3000);
    first.close();
    const next = await page({
      device: first.device,
      tab: first.tab,
      sender: wire(first.tv),
    });
    await wait(500);
    expect(next.view()).toMatchObject({ place: 'tv', cast: { phase: 'on', status: 'playing' } });
    expect(next.view().playing?.name).toContain('WFMU');
    // Its next tap still counts as newer than the ones before the reload.
    await next.play('KEXP');
    await wait(3000);
    expect(first.tv.state).toMatchObject({ name: KEXP, status: 'playing', others: false });
    expect(next.plays()).toBe(0);
  });

  it('a reload that finds no TV holds the station, silently, whatever another tab has kept', async () => {
    const first = await casting();
    first.tv.close();
    first.close();
    first.device.setItem(LAST_KEY, JSON.stringify({ name: KEXP, as: 'on' }));
    const next = await page({ device: first.device, tab: first.tab, sender: wire(first.tv) });
    expect(next.view()).toMatchObject({ place: 'tv', playing: { name: KEXP } });
    await wait(FIND_MS);
    await next.view().actions.refresh();
    expect(next.view()).toMatchObject({ place: 'phone', phone: { status: 'paused' } });
    expect(next.plays()).toBe(0);
  });

  it('nor does one that was stopped, whatever another tab has kept', async () => {
    const first = await casting();
    await first.stop();
    await wait(500);
    first.tv.close();
    first.close();
    first.device.setItem(LAST_KEY, JSON.stringify({ name: KEXP, as: 'on' }));
    const next = await page({ device: first.device, tab: first.tab, sender: wire(first.tv) });
    await wait(FIND_MS);
    expect(next.view().cast.phase).toBe('off');
    await next.view().actions.refresh();
    await wait(1000);
    expect(next.view().phone).toMatchObject({ status: 'paused', ready: true });
    expect(next.plays()).toBe(0);
  });

  it('another tab hears that this one has the ear, though the TV makes the sound', async () => {
    const said: string[] = [];
    const tabs: Tabs = { onmessage: null, postMessage: (m) => said.push(m), close: () => {} };
    const p = await casting('KEXP', { tabs });
    tabs.onmessage?.({ data: 'sounding?' } as MessageEvent);
    expect(said).toEqual(['sounding']);
    p.tap();
    tabs.onmessage?.({ data: 'sounding?' } as MessageEvent);
    expect(said).toHaveLength(1);
  });

  it('an old note asks Google for nothing', async () => {
    const first = await casting();
    first.close();
    await wait(REJOIN_WITHIN_MS);
    const next = await page({ device: first.device, tab: first.tab });
    expect(next.sender.log).toEqual([]);
    expect(next.view().cast.phase).toBe('off');
    expect(first.tab.kept.has(CAST_KEY)).toBe(false);
  });

  it('forgets the TV when a cast ends', async () => {
    const p = await casting();
    expect(p.device.kept.get(CAST_TV_KEY)).toBe('Den TV');
    p.tap();
    expect(p.device.kept.get(CAST_TV_KEY)).toBe('');
    expect(p.tab.kept.has(CAST_KEY)).toBe(false);
  });

  it('cannot start while locked, and can be let go of', async () => {
    const p = await casting();
    await p.lock();
    expect(p.view()).toMatchObject({ locked: true, place: 'tv', playing: { name: KEXP } });
    p.tap();
    expect(p.view().cast.phase).toBe('off');
    await wait(1000);
    p.tap();
    expect(p.view().cast.phase).toBe('off');
  });

  it('is not for the house', async () => {
    const p = await page({ set: 'stopped' });
    p.tap();
    expect(p.sender.log).toEqual([]);
  });

  it('with no way to a TV the tap does nothing, and nothing is kept', async () => {
    const p = await page({ cast: false });
    p.tap();
    await p.play('KEXP');
    expect(p.view()).toMatchObject({ place: 'phone', cast: { phase: 'off' }, phoneLive: true });
    expect([...p.device.kept.keys()]).toEqual([LAST_KEY]);
  });

  it('a TV that never speaks leaves the phone as it was', async () => {
    const p = await page();
    await p.play('KEXP');
    p.tap();
    p.sender.emit({ type: 'connected', attempt: 1, tv: 'Den TV', session: 's1' });
    await wait(FIRST_WORD_MS);
    expect(p.view()).toMatchObject({ phoneLive: true, cast: { note: { kind: 'no-answer' } } });
    expect(p.audio.log.filter((l) => l !== 'play' && !l.startsWith('play '))).toEqual([]);
  });
});

// ---- both ends over a bad line ----

function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('over a line that loses, delays, repeats and reorders', () => {
  it.each(Array.from({ length: 25 }, (_, seed) => seed))(
    'both ends agree, seed %i',
    async (seed) => {
      const roll = dice(seed + 1);
      const bad: Line = (deliver) => {
        if (roll() < 0.35) return;
        setTimeout(deliver, roll() * 2500);
        if (roll() < 0.25) setTimeout(deliver, roll() * 6000);
      };
      const tv = pretendTv({ line: bad, tunes: () => (roll() < 0.85 ? 'playing' : 'failed') });
      const p = await page({ sender: wire(tv) });
      let casts = 0;
      for (let i = 0; i < 60; i++) {
        const what = roll();
        const { stations, place } = p.view();
        const plays = p.plays();
        if (what < 0.45) await p.view().actions.play(stations[Math.floor(roll() * 6)]?.slot ?? 1);
        else if (what < 0.55) await p.stop();
        else if (what < 0.65) see(roll() < 0.3);
        else if (what < 0.72 && tv.running && tv.state.name) tv.itself({ status: 'paused' });
        else if (place === 'phone' || what > 0.97) p.tap();
        await wait(roll() * 4000);
        const now = p.view();
        if (now.place === 'tv') {
          casts++;
          expect(now.phoneLive).toBe(false);
          if (place === 'tv') expect(p.plays()).toBe(plays);
        }
      }
      expect(casts).toBeGreaterThan(0);

      // The line is no better than it was, but the hands are still.
      see(true);
      await wait(90_000);
      // Then what was last said has the time to arrive.
      tv.setLine(good);
      await wait(30_000);
      const now = p.view();
      if (now.place === 'tv') {
        expect(now.cast.phase).toBe('on');
        expect(tv.running).toBe(true);
        expect(now.cast.status).toBe(tv.state.status);
        if (tv.state.status !== 'failed') expect(now.playing?.name ?? null).toBe(tv.state.name);
        expect(now.phoneLive).toBe(false);
      } else {
        expect(now.cast.phase).toBe('off');
      }
    },
  );
});
