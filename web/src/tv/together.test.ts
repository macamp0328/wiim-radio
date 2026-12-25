// Both ends of a cast, each the real one (#334): a phone's store with its cast machine, and the TV's
// desk with its own store. Between them a line that loses, delays, doubles and reorders messages.
// Whatever happens, once it is quiet both must say the same, and no more than one of them may sound.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleSender,
  createSampleServer,
  createStore,
  type SampleSender,
  type Store,
} from '../api';
import { BASE_NOW } from '../api/fixtures/sets';
import { type TestTv, testTv } from './testTv';

type Line = (deliver: () => void) => void;
const good: Line = (deliver) => void setTimeout(deliver, 20);

/** The same numbers for the same seed, so that a run that fails can be run again. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const bad =
  (roll: () => number): Line =>
  (deliver) => {
    if (roll() < 0.35) return;
    setTimeout(deliver, roll() * 1800);
    if (roll() < 0.25) setTimeout(deliver, roll() * 4000);
  };

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ends: (() => void)[] = [];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const end of ends.splice(0)) end();
  vi.useRealTimers();
});

/** One TV, and a way for phones to it. */
function room() {
  let line = good;
  let tv: TestTv | null = null;
  const joined = new Map<string, (state: unknown) => void>();
  const close = () => {
    tv?.close();
    tv = null;
  };
  ends.push(close);
  const open = () => {
    tv ??= testTv({
      onTell(state, to) {
        const text = JSON.stringify(state);
        for (const [id, hear] of joined) {
          if (to === undefined || to === id) line(() => joined.get(id) === hear && hear(text));
        }
      },
    });
  };
  const count = () => tv?.phones(joined.size);

  function sender(id: string): SampleSender {
    let attemptOf: number | null = null;
    const pretend = createSampleSender({
      onSend: (message) => {
        if (attemptOf === null) return;
        const text = JSON.stringify(message);
        line(() => tv?.say(text, id));
      },
    });
    const join = (attempt: number) => {
      attemptOf = attempt;
      joined.set(id, (text) =>
        pretend.emit({ type: 'said', attempt, state: JSON.parse(text as string) }),
      );
      count();
      pretend.emit({ type: 'connected', attempt, tv: 'Den TV', session: 's1' });
    };
    return {
      ...pretend,
      choose(attempt) {
        pretend.emit({ type: 'listing', attempt });
        setTimeout(() => {
          open();
          join(attempt);
        }, 900);
      },
      rejoin(attempt) {
        setTimeout(() => tv && join(attempt), 100);
      },
      leave(attempt, shut) {
        if (attemptOf !== attempt) return;
        attemptOf = null;
        joined.delete(id);
        count();
        if (shut) close();
      },
    };
  }
  return {
    sender,
    setLine: (next: Line) => {
      line = next;
    },
    tv: () => tv,
  };
}

async function phone(place: ReturnType<typeof room>, id = 'p1') {
  const server = createSampleServer({ set: 'hosted', clock: () => BASE_NOW });
  const store: Store = createStore({
    client: createClient({ fetch: server.fetch }),
    audio: createSampleAudio(),
    storage: null,
    tabs: null,
    poll: false,
    clock: () => BASE_NOW,
    cast: { sender: place.sender(id), tabStorage: null, client: id },
  });
  ends.push(() => store.destroy());
  store.subscribe(() => {});
  await wait(1000);
  const view = () => store.getSnapshot();
  return {
    view,
    names: () => view().stations.map((s) => s.name),
    play: (name: string) =>
      void view().actions.play(view().stations.find((s) => s.name === name)?.slot ?? -1),
    stop: () => void view().actions.stop(),
    tap: () => view().actions.castTap(),
  };
}

const KEXP = 'KEXP 90.3';
const WFMU = 'WFMU 91.1';

describe('a real phone and a real TV', () => {
  it('move the sound over, change it, stop it and let go', async () => {
    const place = room();
    const p = await phone(place);
    p.play(KEXP);
    await wait(100);
    p.tap();
    await wait(4000);
    expect(p.view()).toMatchObject({ place: 'tv', phoneLive: false, cast: { status: 'playing' } });
    expect(place.tv()?.desk.get()).toMatchObject({ name: KEXP, status: 'playing' });
    p.play(WFMU);
    await wait(500);
    expect(place.tv()?.desk.get()).toMatchObject({ name: WFMU, status: 'playing' });
    p.stop();
    await wait(500);
    expect(place.tv()?.desk.get().status).toBe('silent');
    expect(p.view()).toMatchObject({ place: 'tv', playing: null });
    p.tap();
    await wait(500);
    expect(place.tv()).toBeNull();
  });

  it('a second phone finds the music of the first, and neither ends the other', async () => {
    const place = room();
    const [a, b] = [await phone(place, 'a'), await phone(place, 'b')];
    a.play(KEXP);
    a.tap();
    await wait(4000);
    b.play(WFMU);
    await wait(100);
    b.tap();
    await wait(4000);
    expect(b.view()).toMatchObject({ place: 'tv', phoneLive: false, playing: { name: KEXP } });
    b.play(WFMU);
    await wait(500);
    expect(a.view().playing?.name).toBe(WFMU);
    a.tap(); // lets go
    await wait(500);
    expect(place.tv()?.desk.get()).toMatchObject({ name: WFMU, status: 'playing' });
    expect(b.view()).toMatchObject({ place: 'tv', playing: { name: WFMU } });
  });

  it.each(Array.from({ length: 60 }, (_, i) => i + 1))(
    'agree in the end over a bad line, run %i',
    async (seed) => {
      const roll = dice(seed);
      const place = room();
      const p = await phone(place);
      const names = p.names().slice(0, 6);
      if (roll() < 0.7) p.play(names[0] as string);
      await wait(100);
      p.tap();
      await wait(2500); // connected, on a good line
      place.setLine(bad(roll));
      for (let step = 0; step < 25; step++) {
        const what = roll();
        if (what < 0.6) p.play(names[Math.floor(roll() * names.length)] as string);
        else if (what < 0.8) p.stop();
        else if (what < 0.86) place.tv()?.audio.emit('paused');
        else if (what < 0.92) place.tv()?.audio.emit('error');
        await wait(roll() * 1500);
        // Moving is the one time when both may sound.
        const { phoneLive, cast } = p.view();
        const tvSounds = place.tv()?.desk.get().status === 'playing';
        if (phoneLive && tvSounds) expect(cast.phase).toMatch(/moving|off/);
      }
      place.setLine(good);
      await wait(30_000);
      const view = p.view();
      const tv = place.tv()?.desk.get();
      if (view.cast.phase === 'on') {
        expect({ name: view.playing?.name ?? null, status: view.cast.status }).toEqual({
          name: tv?.name,
          status: tv?.status,
        });
        expect(view.phoneLive).toBe(false);
      } else {
        // It gave up on the bad line, and says so.
        expect(view.cast).toMatchObject({ phase: 'off', note: { kind: 'unreachable' } });
        expect(view.phoneLive).toBe(false);
      }
    },
  );
});
