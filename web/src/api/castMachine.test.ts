// The cast machine (#334): every event in every state, and thousands of random runs against its rules.
import { describe, expect, it } from 'vitest';
import {
  ANSWER_MS,
  BEAT_MS,
  type CastEvent,
  type CastPhase,
  type CastState,
  castOff,
  castStep,
  DOUBLE_TAP_MS,
  FIND_MS,
  type Here,
  isAway,
  isRemote,
  LIST_MS,
  markOf,
  outgoing,
  type Picture,
  pictureOf,
  REPEAT_MS,
  SCRIPT_MS,
  type TvVolume,
  WAKE_MS,
} from './castMachine';
import type { TvState, TvStatus } from './castMessages';

const ME = 'me';
const said = (over: Partial<TvState> = {}): TvState => ({
  type: 'state',
  v: 1,
  boot: 5,
  rev: 1,
  name: null,
  status: 'silent',
  acks: { [ME]: 0 },
  others: false,
  ...over,
});
const hears = (over: Partial<TvState> = {}, attempt = 1): CastEvent => ({
  type: 'said',
  attempt,
  state: said(over),
});
const here = (status: Here['status'], name: string | null = 'KEXP'): CastEvent => ({
  type: 'here',
  here: { name, status },
});
const CONNECTED = {
  type: 'connected',
  attempt: 1,
  tv: 'Den TV',
  session: 's1',
} as const satisfies CastEvent;
const TAP = { type: 'tap', at: 1e6 } as const satisfies CastEvent;

/** Run events, and gather what they set off as short words. */
function run(from: CastState, ...events: CastEvent[]) {
  let state = from;
  const did: string[] = [];
  for (const event of events) {
    const step = castStep(state, event);
    state = step.state;
    for (const e of step.effects) {
      if (e.do === 'leave') did.push(`${e.close ? 'close' : 'leave'} ${e.attempt}`);
      else if (e.do === 'send') did.push(`send ${e.message.type === 'want' && e.message.name}`);
      else if ('name' in e) did.push(`${e.do} ${e.name}`);
      else did.push(e.do);
    }
  }
  return { state, did };
}

const off = castOff(ME);
const ringing = run(off, here('sounding')).state;
const opening = run(ringing, { type: 'tap', at: 0 }).state;
const connecting = run(opening, { type: 'listing', attempt: 1 }, CONNECTED).state;
const moving = run(connecting, hears()).state;
const on = run(
  moving,
  hears({ rev: 2, name: 'KEXP', status: 'playing', acks: { [ME]: 1 } }),
  here('quiet', null),
).state;
const reconnecting = run(on, { type: 'lost', attempt: 1 }).state;
const timeout = (s: CastState): CastEvent => ({ type: 'timeout', id: s.wait?.id ?? -1 });

const START: Record<CastPhase, CastState> = {
  off: ringing,
  opening,
  connecting,
  moving,
  on,
  reconnecting,
};
const PHASES = Object.keys(START) as CastPhase[];

it('has a start for each state', () => {
  for (const phase of PHASES) expect(START[phase].phase).toBe(phase);
});

// ---- the table ----

/** What comes of it: the state after, the note if it is off, and what is done. */
type Cell = [CastPhase, string | null, ...string[]];
type Row = Record<CastPhase, Cell>;
const stays = (over: Partial<Row> = {}): Row => ({
  off: ['off', null],
  opening: ['opening', null],
  connecting: ['connecting', null],
  moving: ['moving', null],
  on: ['on', null],
  reconnecting: ['reconnecting', null],
  ...over,
});

const OTHER = { rev: 9, name: 'WFMU', acks: { [ME]: 0, you: 4 }, others: true };
const MINE = { rev: 9, name: 'KEXP', acks: { [ME]: 1 } };

// Typed by the machine's own list of events, so a new one without a row does not compile.
const TABLE: Record<CastEvent['type'], [string, CastEvent | ((s: CastState) => CastEvent), Row][]> =
  {
    tap: [
      [
        'a tap',
        TAP,
        {
          off: ['opening', null, 'choose'],
          opening: ['opening', null],
          connecting: ['off', null, 'leave 1'],
          moving: ['off', null, 'close 1'],
          on: ['off', null, 'close 1', 'hold KEXP'],
          reconnecting: ['off', null, 'close 1', 'hold KEXP'],
        },
      ],
      [
        'the second half of a double tap',
        (s) => ({ type: 'tap', at: s.tappedAt + DOUBLE_TAP_MS - 1 }),
        stays({ off: ['opening', null, 'choose'] }), // which was never tapped before
      ],
    ],
    play: [
      [
        "another station's key",
        { type: 'play', name: 'WFMU' },
        stays({
          off: ['off', null, 'play-here WFMU'],
          opening: ['opening', null, 'play-here WFMU'],
          connecting: ['connecting', null, 'play-here WFMU'],
          moving: ['on', null, 'release'],
        }),
      ],
      [
        "the same station's key",
        { type: 'play', name: 'KEXP' },
        stays({
          off: ['off', null, 'play-here KEXP'],
          opening: ['opening', null, 'play-here KEXP'],
          connecting: ['connecting', null, 'play-here KEXP'],
        }),
      ],
    ],
    stop: [
      [
        'Stop',
        { type: 'stop' },
        stays({
          off: ['off', null, 'stop-here'],
          opening: ['opening', null, 'stop-here'],
          connecting: ['connecting', null, 'stop-here'],
          moving: ['on', null, 'release'],
        }),
      ],
    ],
    volume: [
      ['the TV says how loud it is', { type: 'volume', attempt: 1, level: 0.3 }, stays()],
      ['it is not for a phone to change', { type: 'volume', attempt: 1, level: null }, stays()],
    ],
    // The TV has not said how loud it is, so there is nothing to turn: see "how loud the TV is".
    turn: [['the fader', { type: 'turn', level: 0.5 }, stays()]],
    here: [
      ['the phone falls silent', here('quiet'), stays({ moving: ['on', null, 'release'] })],
      [
        'its stream drops',
        here('tuning'),
        stays({
          moving: ['on', null, 'release'],
          on: ['on', null, 'release'],
          reconnecting: ['reconnecting', null, 'release'],
        }),
      ],
      [
        'the phone sounds',
        here('sounding'),
        stays({ on: ['on', null, 'release'], reconnecting: ['reconnecting', null, 'release'] }),
      ],
    ],
    listing: [['the list opens', { type: 'listing', attempt: 1 }, stays()]],
    'needs-tap': [
      [
        'the browser wants a fresh tap',
        { type: 'needs-tap', attempt: 1 },
        stays({ opening: ['off', 'tap-again'] }),
      ],
    ],
    'no-script': [
      [
        'the script is blocked',
        { type: 'no-script', attempt: 1 },
        stays({ opening: ['off', 'no-script'] }),
      ],
    ],
    closed: [
      ['the list is closed', { type: 'closed', attempt: 1 }, stays({ opening: ['off', null] })],
    ],
    chosen: [
      [
        'a TV is chosen',
        { type: 'chosen', attempt: 1, tv: 'Den TV' },
        stays({ opening: ['connecting', null] }),
      ],
    ],
    connected: [
      ['the TV connects', CONNECTED, stays({ opening: ['connecting', null] })],
      [
        'a TV given up connects late',
        { ...CONNECTED, attempt: 0 },
        {
          off: ['off', null, 'leave 0'],
          opening: ['opening', null, 'leave 0'],
          connecting: ['connecting', null, 'leave 0'],
          moving: ['moving', null, 'leave 0'],
          on: ['on', null, 'leave 0'],
          reconnecting: ['reconnecting', null, 'leave 0'],
        },
      ],
    ],
    failed: [
      [
        'no session comes of it',
        { type: 'failed', attempt: 1 },
        stays({
          opening: ['off', 'no-answer', 'leave 1'],
          connecting: ['off', 'no-answer', 'leave 1'],
        }),
      ],
    ],
    said: [
      [
        'the TV is silent',
        hears({ rev: 9 }),
        stays({
          opening: ['moving', null],
          connecting: ['moving', null],
          reconnecting: ['on', null],
        }),
      ],
      [
        "the TV plays somebody's station",
        hears({ ...OTHER, status: 'playing' }),
        stays({
          opening: ['on', null, 'release'],
          connecting: ['on', null, 'release'],
          moving: ['on', null, 'release'],
          reconnecting: ['on', null],
        }),
      ],
      [
        'the TV tunes what this phone asked for',
        hears({ ...MINE, status: 'tuning' }),
        stays({
          opening: ['on', null, 'release'],
          connecting: ['on', null, 'release'],
          reconnecting: ['on', null],
        }),
      ],
      [
        'the TV plays what this phone asked for',
        hears({ ...MINE, status: 'playing' }),
        stays({
          opening: ['on', null, 'release'],
          connecting: ['on', null, 'release'],
          moving: ['on', null, 'release'],
          reconnecting: ['on', null],
        }),
      ],
      [
        'the TV could not play it',
        hears({ ...MINE, status: 'failed' }),
        stays({
          opening: ['moving', null],
          connecting: ['moving', null],
          moving: ['off', 'could-not-play', 'close 1'],
          reconnecting: ['on', null],
        }),
      ],
      [
        'the TV was paused from its own side',
        hears({ ...MINE, status: 'paused' }),
        stays({
          opening: ['moving', null],
          connecting: ['moving', null],
          moving: ['on', null, 'release'],
          reconnecting: ['on', null],
        }),
      ],
      [
        "the TV's page is too old",
        hears({ ...MINE, status: 'playing', v: 0 }),
        stays({
          opening: ['off', 'old-tv', 'close 1'],
          connecting: ['off', 'old-tv', 'close 1'],
          moving: ['off', 'old-tv', 'close 1'],
          on: ['off', 'old-tv', 'close 1', 'hold KEXP'],
          reconnecting: ['off', 'old-tv', 'close 1', 'hold KEXP'],
        }),
      ],
    ],
    lost: [
      [
        'the line drops',
        { type: 'lost', attempt: 1 },
        stays({ moving: ['moving', null, 'rejoin'], on: ['reconnecting', null, 'rejoin'] }),
      ],
    ],
    ended: [
      [
        'the session ends',
        { type: 'ended', attempt: 1 },
        {
          off: ['off', null],
          opening: ['off', 'no-answer'],
          connecting: ['off', 'no-answer'],
          moving: ['off', 'stopped'],
          on: ['off', 'stopped', 'hold KEXP'],
          reconnecting: ['off', 'stopped', 'hold KEXP'],
        },
      ],
    ],
    resume: [
      [
        'the page was loaded again',
        {
          type: 'resume',
          mark: {
            client: ME,
            session: 's1',
            tv: 'Den TV',
            n: 4,
            picture: { name: 'KEXP', status: 'playing' },
          },
        },
        stays({ off: ['reconnecting', null, 'rejoin'] }),
      ],
    ],
    left: [
      [
        'the station leaves the lineup',
        { type: 'left', name: 'KEXP' },
        stays({ moving: ['on', null, 'release'] }),
      ],
      ['another station leaves it', { type: 'left', name: 'WFMU' }, stays()],
    ],
    sleep: [['nobody looks at the page', { type: 'sleep' }, stays()]],
    wake: [
      [
        'the page is looked at again',
        { type: 'wake' },
        stays({ reconnecting: ['reconnecting', null, 'rejoin'] }),
      ],
    ],
    timeout: [
      [
        'the wait is over',
        timeout,
        {
          off: ['off', null],
          opening: ['off', 'no-script', 'leave 1'],
          connecting: ['off', 'no-answer', 'leave 1'],
          moving: ['off', 'could-not-play', 'close 1'],
          on: ['on', null], // the beat: it asks
          reconnecting: ['off', 'unreachable', 'leave 1', 'hold KEXP'],
        },
      ],
      ['an old wait is over', { type: 'timeout', id: -1 }, stays()],
    ],
  };

describe('every event in every state', () => {
  for (const [type, rows] of Object.entries(TABLE)) {
    it.each(rows)(`${type}: %s`, (_, event, row) => {
      for (const phase of PHASES) {
        const from = START[phase];
        const { state, did } = run(from, typeof event === 'function' ? event(from) : event);
        const [after, note, ...effects] = row[phase];
        expect({ phase, after: state.phase, note: state.note?.kind ?? null, did }).toEqual({
          phase,
          after,
          note,
          did: effects,
        });
      }
    });
  }
});

describe('how loud the TV is (#395)', () => {
  const level = (level: TvVolume): CastEvent => ({ type: 'volume', attempt: 1, level });
  const turn = (level: number): CastEvent => ({ type: 'turn', level });

  it('is what the TV says, and what the listener asks of it at once', () => {
    const known = run(on, level(0.3));
    expect(known.state.volume).toBe(0.3);
    expect(known.did).toEqual([]); // hearing it never sets it
    const step = castStep(known.state, turn(0.55));
    expect(step.state.volume).toBe(0.55);
    expect(step.effects).toEqual([{ do: 'turn', level: 0.55 }]);
    expect(castStep(known.state, turn(7)).effects).toEqual([{ do: 'turn', level: 1 }]);
  });

  it('is not changed before the TV has the sound, without a line, or where it is fixed', () => {
    const early = run(connecting, level(0.3)).state;
    expect(run(early, turn(0.9)).did).toEqual([]);
    const lost = run(on, level(0.3), { type: 'lost', attempt: 1 }).state;
    expect(run(lost, turn(0.9)).did).toEqual([]);
    expect(run(on, level(null), turn(0.9)).did).toEqual([]);
    expect(run(on, level('fixed'), turn(0.9)).did).toEqual([]);
  });

  it('is forgotten with the cast', () => {
    expect(run(on, level(0.3), TAP).state).toMatchObject({ phase: 'off', volume: null });
  });
});

// ---- inside "on" ----

describe("the deck, by the TV's status", () => {
  const at = (status: TvStatus) =>
    run(on, hears({ rev: 3, name: status === 'silent' ? null : 'KEXP', status, acks: { [ME]: 1 } }))
      .state;
  const TUNES: Picture = { name: 'KEXP', status: 'tuning' };
  const NOTHING: Picture = { name: null, status: 'silent' };

  it.each<[TvStatus, asks: boolean, stops: boolean]>([
    ['silent', true, false],
    ['tuning', false, true],
    ['playing', false, true],
    ['lost', true, true],
    ['failed', true, true],
    ['paused', true, true],
  ])('%s: its key asks %s, Stop asks %s', (status, asks, stops) => {
    const from = at(status);
    expect(pictureOf(from).status).toBe(status);
    const pressed = run(from, { type: 'play', name: 'KEXP' }).state;
    expect(pressed.wish !== null).toBe(asks);
    if (asks) expect(pictureOf(pressed)).toEqual(TUNES);
    const stopped = run(from, { type: 'stop' }).state;
    expect(stopped.wish !== null).toBe(stops);
    expect(pictureOf(stopped)).toEqual(NOTHING);
  });

  it('shows a tap at once and never flickers back to what was', () => {
    const tapped = run(on, { type: 'play', name: 'WFMU' }).state;
    // The TV had not had it yet.
    const early = run(tapped, hears({ ...MINE, status: 'playing' })).state;
    expect(pictureOf(early)).toEqual({ name: 'WFMU', status: 'tuning' });
    const taken = run(
      early,
      hears({ rev: 10, name: 'WFMU', status: 'playing', acks: { [ME]: 2 } }),
    ).state;
    expect(pictureOf(taken)).toEqual({ name: 'WFMU', status: 'playing' });
    expect(taken.wish).toBeNull();
  });

  it('sends the last of ten quick taps only', () => {
    let s = on;
    for (let i = 0; i < 10; i++) s = run(s, { type: 'play', name: `S${i}` }).state;
    expect(outgoing(s)).toEqual({
      message: { type: 'want', v: 1, client: ME, n: 11, name: 'S9' },
      every: REPEAT_MS,
    });
  });

  it('a second tap on the same key is nothing', () => {
    const one = run(on, { type: 'play', name: 'WFMU' }).state;
    expect(run(one, { type: 'play', name: 'WFMU' }).state).toBe(one);
  });

  it('ignores a word that is late', () => {
    const next = run(on, hears({ rev: 8, name: 'WFMU', status: 'playing', acks: { [ME]: 1 } }));
    expect(run(next.state, hears({ ...MINE, rev: 7, status: 'paused' })).state).toBe(next.state);
  });

  it("believes a page of the TV's that started later, from its first word", () => {
    const s = run(on, hears({ boot: 6, rev: 0, acks: {} })).state;
    expect(pictureOf(s)).toEqual(NOTHING);
    expect(run(s, hears({ ...MINE, rev: 99, status: 'playing' })).state).toBe(s); // of the old page
  });
});

// ---- the waits ----

describe('the waits', () => {
  it('a tap unanswered for five seconds means looking for the TV, and keeps the tap', () => {
    const s = run(on, { type: 'play', name: 'WFMU' }).state;
    expect(s.wait).toMatchObject({ kind: 'answer', ms: ANSWER_MS });
    const looking = run(s, timeout(s)).state;
    expect(looking.phase).toBe('reconnecting');
    expect(pictureOf(looking)).toEqual({ name: 'WFMU', status: 'tuning' });
    // Found: the tap is sent, and it is "on" when the TV has it.
    const found = run(looking, { ...CONNECTED }, hears({ ...MINE, status: 'playing' })).state;
    expect(found.phase).toBe('reconnecting');
    expect(outgoing(found)?.message).toMatchObject({ type: 'want', name: 'WFMU' });
    const done = run(
      found,
      hears({ rev: 10, name: 'WFMU', status: 'tuning', acks: { [ME]: 2 } }),
    ).state;
    expect(done.phase).toBe('on');
  });

  it('more taps do not put that end off, and a word from the TV that took one up does', () => {
    const one = run(on, { type: 'play', name: 'A' }).state;
    const two = run(one, { type: 'play', name: 'B' }).state;
    expect(two.wait).toEqual(one.wait);
    expect(run(two, hears({ ...MINE, status: 'playing' })).state.wait).toEqual(one.wait);
    const taken = hears({ rev: 9, name: 'A', status: 'tuning', acks: { [ME]: 2 } });
    expect(run(two, taken).state.wait?.id).not.toBe(one.wait?.id);
  });

  it('asks how the TV is now and then, since its last word may have been lost', () => {
    expect(on.wait).toMatchObject({ kind: 'beat', ms: BEAT_MS });
    const asking = run(on, timeout(on)).state;
    expect(asking).toMatchObject({ asking: true, wait: { kind: 'answer' } });
    expect(outgoing(asking)?.every).toBe(REPEAT_MS);
  });

  it('gives nothing up while nobody looks, then asks and waits three seconds', () => {
    const asleep = run(on, { type: 'sleep' }).state;
    expect(asleep.wait).toBeNull();
    expect(run(asleep, { type: 'play', name: 'WFMU' }).state.wait).toBeNull();
    const awake = run(asleep, { type: 'wake' }).state;
    expect(awake).toMatchObject({ phase: 'on', asking: true, wait: { ms: WAKE_MS } });
    expect(pictureOf(awake)).toEqual({ name: 'KEXP', status: 'playing' });
  });

  it('a line that drops while moving is found again, so that giving up can still silence the TV', () => {
    // The TV has the station, and somebody else is on it too.
    const taken = hears({ rev: 2, name: 'KEXP', status: 'tuning', acks: { [ME]: 1, other: 1 } });
    const lost = run(moving, taken, { type: 'lost', attempt: 1 });
    expect(lost.did).toEqual(['rejoin']);
    expect(outgoing(lost.state)).toBeNull();
    expect(lost.state.wait).toEqual(moving.wait); // the end of the move is not put off
    const found = run(lost.state, CONNECTED).state;
    expect(outgoing(found)?.message.type).toBe('hello');
    const over = run(found, timeout(found));
    expect(over.did).toEqual(['send null', 'leave 1']);
    expect(over.state.note).toMatchObject({ kind: 'could-not-play' });
  });

  it('giving up a move with no line to the TV says that it may still be playing', () => {
    const lost = run(moving, { type: 'lost', attempt: 1 }).state;
    for (const event of [timeout(lost), TAP]) {
      expect(run(lost, event).state).toMatchObject({
        phase: 'off',
        note: { kind: 'unreachable', tv: 'Den TV' },
        here: { name: 'KEXP', status: 'sounding' },
      });
    }
  });

  it('times the script, the list and the search', () => {
    expect(opening.wait).toMatchObject({ kind: 'script', ms: SCRIPT_MS });
    const list = run(opening, { type: 'listing', attempt: 1 }).state;
    expect(list.wait).toMatchObject({ kind: 'list', ms: LIST_MS });
    expect(run(list, timeout(list)).state).toMatchObject({ phase: 'off', note: null });
    expect(reconnecting.wait).toMatchObject({ kind: 'find', ms: FIND_MS });
  });
});

// ---- other phones, and letting go ----

describe('with other phones', () => {
  const shared = run(on, hears({ ...OTHER, status: 'playing' })).state;

  it('letting go leaves the TV to them', () => {
    expect(run(shared, TAP).did).toEqual(['leave 1', 'hold WFMU']);
  });

  it('knows of one that is no longer in the acks', () => {
    const s = run(on, hears({ ...MINE, status: 'playing', others: true })).state;
    expect(run(s, TAP).did[0]).toBe('leave 1');
  });

  it('knows of them from the acks too', () => {
    const s = run(on, hears({ ...MINE, status: 'playing', acks: { [ME]: 1, you: 0 } })).state;
    expect(run(s, TAP).did[0]).toBe('leave 1');
  });

  it('a move that is given up takes its station off the TV, which stays for them', () => {
    const s = run(connecting, hears({ others: true, acks: { you: 3 } })).state;
    expect(s.phase).toBe('moving');
    expect(run(s, TAP).did).toEqual(['send null', 'leave 1']);
  });
});

describe('arriving at the TV', () => {
  const withPhone = (status: Here['status'], name: string | null) =>
    run(connecting, here(status, name), hears());

  it('a quiet phone just gets a silent TV, and keeps the station it holds', () => {
    expect(withPhone('quiet', 'KEXP')).toMatchObject({
      state: { phase: 'on', wish: null },
      did: [],
    });
  });

  it('a phone still tuning has the TV tune it instead', () => {
    const { state, did } = withPhone('tuning', 'KEXP');
    expect(state).toMatchObject({ phase: 'on', wish: { name: 'KEXP' } });
    expect(did).toEqual(['release']);
  });

  it('numbers its wishes above any the TV has had from it', () => {
    const s = run(connecting, hears({ acks: { [ME]: 40 } })).state;
    expect(s.wish?.n).toBe(41);
  });

  it("asks again when the TV's page starts afresh under a move", () => {
    const taken = run(moving, hears({ ...MINE, status: 'tuning' })).state;
    const again = run(taken, hears({ boot: 6, rev: 0, acks: {} })).state;
    expect(again).toMatchObject({ phase: 'moving', wish: { name: 'KEXP' } });
  });
});

it('keeps what finds the TV again, and only while there is a cast', () => {
  for (const s of [off, opening, connecting]) expect(markOf(s)).toBeNull();
  expect(markOf(on)).toEqual({
    client: ME,
    session: 's1',
    tv: 'Den TV',
    n: 1,
    picture: { name: 'KEXP', status: 'playing' },
  });
});

// ---- random runs ----

/** A small seeded generator (mulberry32), so that a run that fails can be run again. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('random runs keep the four rules', () => {
  const NAMES = ['KEXP', 'WFMU', 'KALX'];
  const STATUS: TvStatus[] = ['silent', 'tuning', 'playing', 'lost', 'failed', 'paused'];

  it.each(Array.from({ length: 40 }, (_, seed) => seed))('seed %i', (seed) => {
    const roll = dice(seed + 1);
    const pick = <T>(of: readonly T[]): T => of[Math.floor(roll() * of.length)] as T;
    let s = castOff(ME);
    /** The phone's own speaker, which does as it is told. */
    let phone: Here = { name: null, status: 'quiet' };
    let at = 0;
    const seen = new Set<CastPhase>();

    const some = (): CastEvent => {
      const attempt = roll() < 0.85 ? s.attempt : s.attempt - 1;
      const status = pick(STATUS);
      switch (Math.floor(roll() * 20)) {
        case 0:
        case 1:
          return { type: 'tap', at };
        case 2:
        case 3:
          return { type: 'play', name: pick(NAMES) };
        case 4:
          return { type: 'stop' };
        case 5:
          return timeout(s);
        case 6:
          return { type: roll() < 0.5 ? 'sleep' : 'wake' };
        case 7:
          return { type: 'left', name: pick(NAMES) };
        case 8:
          return { type: pick(['needs-tap', 'no-script', 'closed', 'failed'] as const), attempt };
        case 9:
          return { type: pick(['lost', 'ended'] as const), attempt };
        case 10:
          return { type: 'listing', attempt };
        case 11:
          return { type: 'chosen', attempt, tv: 'Den TV' };
        case 12:
          return { type: 'connected', attempt, tv: 'Den TV', session: 's' };
        case 13: {
          // Its own stream comes on, drops, or a call takes it.
          if (phone.name === null || phone.status === 'quiet') return { type: 'wake' };
          phone = { ...phone, status: pick(['sounding', 'tuning', 'quiet'] as const) };
          return { type: 'here', here: phone };
        }
        case 14:
          return { type: 'volume', attempt, level: roll() < 0.8 ? roll() : null };
        case 15:
          return { type: 'turn', level: roll() };
        default:
          return {
            type: 'said',
            attempt,
            state: said({
              boot: s.boot || 5,
              rev: Math.max(0, s.rev + Math.floor(roll() * 5) - 1),
              status,
              name: status === 'silent' ? null : pick(NAMES),
              acks: {
                [ME]: roll() < 0.7 ? s.n : Math.max(0, s.n - 1),
                ...(roll() < 0.2 && { you: 1 }),
              },
              others: roll() < 0.2,
            }),
          };
      }
    };

    for (let i = 0; i < 2000; i++) {
      at += Math.floor(roll() * 1500);
      const queue = [some()];
      for (let event = queue.shift(); event; event = queue.shift()) {
        const was = s;
        const step = castStep(s, event);
        s = step.state;
        const told = () => queue.push({ type: 'here', here: phone });
        for (const effect of step.effects) {
          if (effect.do === 'play-here') {
            // Rule 2: only a key starts the phone.
            expect(event.type).toBe('play');
            phone = { name: effect.name, status: 'sounding' };
            told();
          } else if (effect.do === 'stop-here' || effect.do === 'release') {
            phone = { name: null, status: 'quiet' };
            told();
          } else if (effect.do === 'hold') {
            phone = { name: effect.name, status: 'quiet' };
            told();
          }
        }
        // Rule 3: a tap on a key shows at once.
        if (isRemote(s) && event.type === 'play') expect(pictureOf(s).name).toBe(event.name);
        if (isRemote(s) && event.type === 'stop') expect(pictureOf(s).name).toBeNull();
        // Rule 2: a cast that ends leaves its station, held.
        if (isRemote(was) && s.phase === 'off') {
          expect(phone.status).toBe('quiet');
          const { name } = pictureOf(was);
          if (name && event.type !== 'said') expect(phone.name).toBe(name);
        }
      }
      seen.add(s.phase);
      // Rule 1: where the TV has the sound, the phone has none.
      if (isRemote(s)) expect(phone.status).toBe('quiet');
      if (s.phase === 'moving') expect(phone.status).toBe('sounding');
      // Rule 4: every state but off has a wait with an end, unless nobody looks.
      if (s.phase === 'off') expect(s.wait).toBeNull();
      else if (!(isRemote(s) && s.asleep)) expect(s.wait).not.toBeNull();
      if (s.phase !== 'off') expect(s.note).toBeNull();
      if (isAway(s)) expect(s.boot).toBeGreaterThan(0);
    }

    expect(seen.size).toBe(PHASES.length); // the run has been everywhere

    // Rule 4: and with nothing but silence from here on, it comes to off by itself.
    s = run(s, { type: 'wake' }).state;
    for (let i = 0; i < 6 && s.phase !== 'off'; i++) s = run(s, timeout(s)).state;
    expect(s.phase).toBe('off');
  });
});
