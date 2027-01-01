import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readTvState } from '../api/castMessages';
import { IDLE_MS, MOST_NOTES, MOST_PHONES, NO_LINEUP_MS, UNKNOWN_MS, UNUSED_MS } from './desk';
import { type TestTv, type TestTvOptions, testTv } from './testTv';
import { tvLook } from './words';

const KEXP = 'KEXP 90.3';
const WFMU = 'WFMU 91.1';
const made: TestTv[] = [];

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const tv of made.splice(0)) tv.close();
  vi.useRealTimers();
});

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const want = (n: number, name: string | null, client = 'a') => ({
  type: 'want',
  v: 1,
  client,
  n,
  name,
});
const hello = (client = 'a') => ({ type: 'hello', v: 1, client });

async function tv(options: TestTvOptions = {}, ready = 100) {
  const made1 = testTv(options);
  made.push(made1);
  await wait(ready);
  return made1;
}
const words = (t: TestTv) => {
  const { title, hint, station } = tvLook(t.desk.get(), t.store.getSnapshot());
  return { title, hint, station: station?.name };
};
const plays = (t: TestTv) => t.audio.log.filter((line) => line.startsWith('play '));

describe('what a TV must do with a message', () => {
  it('starts silent, and never plays by itself', async () => {
    const t = await tv();
    await wait(60_000);
    expect(t.desk.get()).toMatchObject({ name: null, status: 'silent' });
    expect(t.audio.log).toEqual([]);
    expect(words(t)).toMatchObject({
      title: 'Nothing on air',
      hint: 'Pick a station on your phone',
    });
  });

  it('answers a hello to the phone that said it, and knows it from then on', async () => {
    const t = await tv();
    t.say(hello());
    expect(t.said()).toMatchObject({ status: 'silent', acks: { a: 0 }, others: false });
    const { rev } = t.said();
    const before = t.link.told.length;
    t.say(hello(), 'p7');
    expect(t.link.told.slice(before)).toEqual([{ state: t.said(), to: 'p7' }]);
    expect(t.said().rev).toBe(rev); // nothing changed
  });

  it('takes up a wish, and says so at once: tuning, then playing', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    // The very first word about it has both, so no phone sees it taken up and still silent.
    expect(t.link.told.at(-1)?.state).toMatchObject({
      name: KEXP,
      status: 'tuning',
      acks: { a: 1 },
    });
    expect(t.link.told).toHaveLength(1);
    await wait(10);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'playing', acks: { a: 1 } });
    expect(t.link.captions).toEqual([KEXP]);
    expect(words(t)).toEqual({ title: undefined, hint: undefined, station: KEXP });
  });

  it('a wish said again, or an older one that comes late, changes nothing', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    t.say(want(2, WFMU));
    await wait(10);
    const before = plays(t).length;
    t.say(want(2, WFMU));
    t.say(want(1, KEXP));
    t.say(want(1, null));
    await wait(10);
    expect(t.said()).toMatchObject({ name: WFMU, status: 'playing', acks: { a: 2 } });
    expect(plays(t)).toHaveLength(before);
  });

  it('acknowledges a wish that changes no sound', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    const before = plays(t).length;
    t.say(want(1, KEXP, 'b'), 'p2');
    expect(t.said()).toMatchObject({ status: 'playing', acks: { a: 1, b: 1 }, others: true });
    expect(plays(t)).toHaveLength(before);
  });

  it('Stop is silence, and the page stays', async () => {
    const t = await tv();
    t.phones(1);
    t.say(want(1, KEXP));
    await wait(10);
    t.say(want(2, null));
    expect(t.said()).toMatchObject({ name: null, status: 'silent', acks: { a: 2 } });
    expect(t.audio.log.at(-1)).toBe('stop');
    await wait(IDLE_MS * 3);
    expect(t.link.closed).toBe(0);
  });

  it('of ten quick wishes the last one plays', async () => {
    const t = await tv();
    const names = t.store.getSnapshot().stations.map((s) => s.name);
    names.slice(0, 10).forEach((name, i) => {
      t.say(want(i + 1, name));
    });
    await wait(100);
    expect(t.said()).toMatchObject({ name: names[9], status: 'playing', acks: { a: 10 } });
  });

  it('ignores what is not a message, and everything it says is one', async () => {
    const t = await tv();
    for (const odd of [null, 7, '{', {}, { type: 'want', v: 1, client: '', n: 1, name: KEXP }]) {
      t.say(odd);
    }
    expect(t.link.told).toEqual([]);
    t.say(JSON.stringify(want(1, KEXP))); // as text too
    await wait(10);
    for (const { state } of t.link.told) expect(readTvState(JSON.stringify(state))).toEqual(state);
    expect(t.link.told.map((x) => x.state.rev)).toEqual([1, 2]);
  });

  it('forgets the phone it has not heard from for longest, never that there were others', async () => {
    const t = await tv();
    t.say(hello('first'));
    for (let i = 0; i < MOST_PHONES; i++) t.say(want(1, KEXP, `c${i}`));
    expect(Object.keys(t.said().acks)).toHaveLength(MOST_PHONES);
    expect(t.said().acks).not.toHaveProperty('first');
    expect(t.said().others).toBe(true);
  });
});

describe('a station it cannot play', () => {
  it('waits for the lineup when a phone is quicker than the server', async () => {
    const t = await tv({ server: 'down' }, 0);
    t.say(want(1, KEXP));
    expect(t.said()).toMatchObject({ name: KEXP, status: 'tuning', acks: { a: 1 } });
    await wait(9000);
    t.now.server = 'up';
    await wait(7000);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'playing' });
  });

  it('gives up when no lineup comes, before a phone that moves here would', async () => {
    const t = await tv({ server: 'down' }, 0);
    t.say(want(1, KEXP));
    await wait(NO_LINEUP_MS + 3000);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'failed' });
    expect(NO_LINEUP_MS + 3000).toBeLessThan(45_000);
  });

  it('looks again for one it does not know, and says no when it never comes', async () => {
    let known = false;
    const t = await tv({ lineup: (s) => s.filter((x) => known || x.name !== KEXP) });
    t.say(want(1, WFMU));
    await wait(10);
    t.say(want(2, KEXP));
    expect(t.audio.log.at(-1)).toBe('stop'); // the old one does not play on
    expect(t.said()).toMatchObject({ name: KEXP, status: 'tuning' });
    known = true;
    await wait(4000);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'playing' });
    t.say(want(3, 'Nobody FM'));
    await wait(UNKNOWN_MS + 3000);
    expect(t.said()).toMatchObject({ name: 'Nobody FM', status: 'failed', acks: { a: 3 } });
    expect(words(t).title).toBe('Nobody FM would not start');
    t.say(want(4, null));
    expect(t.said()).toMatchObject({ name: null, status: 'silent' });
  });

  it('another wish ends the search', async () => {
    const t = await tv();
    t.say(want(1, 'Nobody FM'));
    t.say(want(2, KEXP));
    await wait(UNKNOWN_MS * 2);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'playing' });
  });

  it('says no at once behind the lock', async () => {
    const t = await tv({ server: 'locked' });
    expect(words(t).title).toBe('On Air is locked');
    t.say(want(1, KEXP));
    await wait(4000);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'failed' });
  });

  it('has none without a stream', async () => {
    const t = await tv({ lineup: (s) => s.map((x) => (x.name === KEXP ? { ...x, url: '' } : x)) });
    t.say(want(1, WFMU));
    t.say(want(2, KEXP));
    expect(t.said()).toMatchObject({ name: KEXP, status: 'failed' });
    expect(t.audio.log.at(-1)).toBe('stop');
  });

  it('one that will not start is failed, and the same key tries it again', async () => {
    const t = await tv({ sound: 'fail' });
    t.say(want(1, KEXP));
    await wait(10);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'failed' });
    expect(words(t)).toMatchObject({ title: 'KEXP would not start', station: KEXP });
    t.say(want(2, KEXP));
    expect(plays(t)).toHaveLength(2);
  });
});

describe('while it plays', () => {
  it('says that the signal is lost, that it is back, and that it is gone for good', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    t.audio.emit('error');
    t.audio.emit('waiting');
    expect(t.said().status).toBe('tuning'); // one hiccup is not worth a word
    expect(words(t).title).toBeUndefined(); // nor is it on the TV's own screen
    await wait(1500);
    expect(t.said().status).toBe('playing');

    const hold = await tv({ sound: 'hold' });
    hold.say(want(1, KEXP));
    hold.audio.emit('playing');
    for (let i = 0; i < 2; i++) {
      hold.audio.emit('error');
      await wait(1100);
    }
    expect(hold.said().status).toBe('lost');
    expect(words(hold)).toMatchObject({ title: 'Signal lost', hint: 'Trying again' });
    await wait(10 * 60_000);
    expect(hold.said()).toMatchObject({ name: KEXP, status: 'failed' });
    expect(words(hold).title).toBe('KEXP dropped out');
  });

  it('goes on when the server is away or shuts its door', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    for (const server of ['down', 'locked'] as const) {
      t.now.server = server;
      await wait(5 * 60_000);
      expect(t.said()).toMatchObject({ name: KEXP, status: 'playing' });
      expect(words(t)).toMatchObject({ title: undefined, station: KEXP });
    }
  });

  it("paused from the TV's own side is held, and the phone's key plays it", async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    t.audio.emit('paused');
    expect(t.said()).toMatchObject({ name: KEXP, status: 'paused' });
    expect(words(t).title).toBe('Paused');
    t.say(want(2, KEXP));
    await wait(10);
    expect(t.said().status).toBe('playing');
  });

  it('falls silent when the station leaves the lineup, and says why', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    t.now.lineup = (s) => s.filter((x) => x.name !== KEXP);
    await wait(61_000);
    expect(t.said()).toMatchObject({ name: null, status: 'silent' });
    expect(words(t).title).toBe('KEXP has left On Air');
    t.say(want(2, null));
    expect(words(t).title).toBe('Nothing on air');
  });

  it('keeps its station when the lineup gives it another slot', async () => {
    const t = await tv();
    t.say(want(1, KEXP));
    await wait(10);
    const before = plays(t).length;
    t.now.lineup = (s) => s.map((x, i) => ({ ...x, slot: s.length - i }));
    await wait(61_000);
    expect(t.said()).toMatchObject({ name: KEXP, status: 'playing' });
    expect(plays(t)).toHaveLength(before);
  });
});

// Two phones may be in two states, and every local station has the same number (#38).
describe('a local station', () => {
  it('gives way to another state’s while it plays', async () => {
    const t = await tv();
    t.say(want(1, 'KCFR 90.1'));
    await wait(10);
    expect(t.said()).toMatchObject({ name: 'KCFR 90.1', status: 'playing' });
    t.say(want(2, 'KUHF 88.7'));
    await wait(10);
    expect(t.said()).toMatchObject({ name: 'KUHF 88.7', status: 'playing' });
    expect(plays(t)).toHaveLength(2);
    expect(plays(t).at(-1)).toContain('houstonpublicmedia');
  });
});

describe('closing by itself', () => {
  it('goes soon when nobody ever spoke to it', async () => {
    const t = await tv();
    await wait(UNUSED_MS);
    expect(t.link.closed).toBe(1);
  });

  it('plays on with no phone, for as long as it plays', async () => {
    const t = await tv();
    t.phones(1);
    t.say(want(1, KEXP));
    await wait(10);
    t.phones(0);
    await wait(IDLE_MS * 4);
    expect(t.link.closed).toBe(0);
    t.audio.emit('paused');
    await wait(IDLE_MS - 1000);
    expect(t.link.closed).toBe(0);
    await wait(1000);
    expect(t.link.closed).toBe(1);
  });

  it('a phone that comes back in time keeps it', async () => {
    const t = await tv();
    t.phones(1);
    t.say(hello());
    t.phones(0);
    await wait(IDLE_MS - 1000);
    t.phones(1);
    await wait(IDLE_MS * 2);
    expect(t.link.closed).toBe(0);
  });
});

it('tells what its streams did to whoever asks, who takes no part by it', async () => {
  const t = await tv();
  const before = t.link.told.length;
  t.say({ type: 'trail' }, 'the bench');
  expect(t.link.reports).toEqual([{ lines: [], to: 'the bench' }]);
  expect(t.link.told).toHaveLength(before);
  expect(t.desk.get().status).toBe('silent');
});

it('keeps in its diary what the phones asked for and how many there are, and never who', async () => {
  const t = await tv();
  t.phones(1);
  t.phones(1);
  t.say({ type: 'want', v: 1, client: 'secret-name', n: 1, name: 'KEXP 90.3' });
  t.say({ type: 'want', v: 1, client: 'secret-name', n: 1, name: 'KEXP 90.3' }); // said again: no news
  t.say({ type: 'want', v: 1, client: 'secret-name', n: 2, name: null });
  t.phones(0);
  t.say({ type: 'trail' }, 'the bench');
  const lines = t.link.reports[0]?.lines ?? [];
  expect(lines.map((l) => l.slice(15))).toEqual([
    'phones 1',
    'asked for KEXP 90.3',
    'asked to stop',
    'phones 0',
  ]);
  for (let n = 3; n < 3 + 2 * MOST_NOTES; n++) {
    t.say({ type: 'want', v: 1, client: 'secret-name', n, name: null });
  }
  t.say({ type: 'trail' }, 'the bench');
  expect(t.link.reports[1]?.lines).toHaveLength(MOST_NOTES);
});
