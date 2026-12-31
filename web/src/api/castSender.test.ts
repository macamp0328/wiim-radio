// Google's Cast script behind the small interface (#334), with a pretend window in Google's place.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SenderEvent } from './castMachine';
import { CAST_CHANNEL, readPhoneMessage, readTvState } from './castMessages';
import {
  CAST_SCRIPT,
  type CastWindow,
  createGoogleSender,
  HEED_MS,
  JOIN_MS,
  PROOF_MS,
} from './castSender';

afterEach(() => {
  for (const script of document.querySelectorAll('script')) script.remove();
  vi.restoreAllMocks();
});

const STATE = {
  type: 'state',
  v: 1,
  boot: 1,
  rev: 1,
  name: 'KEXP',
  status: 'playing',
  acks: {},
  others: false,
};

/** The line that came with the tap is no longer a new one. */
function later(ms = JOIN_MS): void {
  const now = Date.now() + ms;
  vi.spyOn(Date, 'now').mockReturnValue(now);
}

/** A window before and after Google's script has run in it. */
function setUp() {
  const active = { isActive: true };
  const line = { closed: false };
  const win: CastWindow = { document, navigator: { userActivation: active } };
  const log: string[] = [];
  let changed: (event: { sessionState: string }) => void = () => {};
  let picked: (receiver: { friendlyName?: string } | null, action: string) => void = () => {};
  let session: ReturnType<typeof makeSession> | null = null;
  let settle: (level: number) => void = () => {};
  let giveUp: () => void = () => {};
  /** The volumes the TV has still to answer for. */
  const answers: (() => void)[] = [];
  let answer: { yes: () => void; no: (why: string) => void } | undefined;

  function makeSession(id: string) {
    let hear: (channel: string, text: string) => void = () => {};
    let turned = () => {};
    const made = {
      volume: 0.4,
      mute: false,
      control: 'attenuation',
      /** Somebody else turned it. */
      turned: (level: number) => {
        made.volume = level;
        turned();
      },
      getVolume: () => made.volume,
      isMute: () => made.mute,
      setVolume: (level: number) => {
        log.push(`volume ${level}`);
        return new Promise<void>((done, fail) => {
          giveUp = () => fail('timeout');
          settle = (at) => {
            made.turned(at);
            done();
          };
          answers.push(() => {
            made.turned(level);
            done();
          });
        });
      },
      setMute: (mute: boolean) => {
        log.push(`mute ${mute}`);
        made.mute = mute;
        return Promise.resolve();
      },
      addEventListener: (_: string, listener: () => void) => {
        turned = listener;
      },
      status: 'connected',
      say: (what: unknown) => hear(CAST_CHANNEL, JSON.stringify(what)),
      getSessionId: () => id,
      getCastDevice: () => ({ friendlyName: 'Den TV', volume: { controlType: made.control } }),
      getSessionObj: () => ({ status: made.status }),
      addMessageListener: (_: string, listener: typeof hear) => {
        hear = listener;
      },
      sendMessage: (channel: string, message: object) => {
        if (line.closed) throw new Error('InvalidStateError');
        log.push(`send ${channel === CAST_CHANNEL} ${JSON.stringify(message)}`);
        return Promise.reject('channel_error'); // never the page's trouble
      },
    };
    return made;
  }

  const context = {
    setOptions: (options: object) => log.push(`options ${JSON.stringify(options)}`),
    requestSession: () => {
      log.push('list');
      return new Promise<void>((yes, no) => {
        answer = { yes, no };
      });
    },
    getCurrentSession: () => session,
    endCurrentSession: (stop: boolean) => {
      log.push(`end ${stop}`);
      session = null;
      changed({ sessionState: 'SESSION_ENDED' });
    },
    addEventListener: (_: string, listener: typeof changed) => {
      changed = listener;
    },
  };

  const sender = createGoogleSender('ABCD1234', win);
  const said: SenderEvent[] = [];
  sender.subscribe((event) => said.push(event));
  return {
    sender,
    said,
    /** Everything but how loud it is, which comes with every connection. */
    types: () => said.filter((e) => e.type !== 'volume').map((e) => `${e.type} ${e.attempt}`),
    volumes: () => said.flatMap((e) => (e.type === 'volume' ? [e.level] : [])),
    answers,
    /** The TV answers with where it is now, whatever it was asked for. */
    answered: (level: number) => settle(level),
    /** It did not turn, or never heard of it. */
    unanswered: () => giveUp(),
    log,
    active,
    line,
    /** Google's framework has a new session, and says nothing of it. */
    quietly(id = 's1') {
      session = makeSession(id);
      return session;
    },
    win,
    scripts: () => [...document.querySelectorAll('script')],
    /** The script has run. */
    arrive(available = true) {
      win.cast = {
        framework: {
          CastContext: { getInstance: () => context },
          CastContextEventType: { SESSION_STATE_CHANGED: 'changed' },
          SessionState: { SESSION_RESUMED: 'SESSION_RESUMED', SESSION_ENDED: 'SESSION_ENDED' },
        },
      };
      win.chrome = {
        cast: {
          AutoJoinPolicy: { ORIGIN_SCOPED: 'origin_scoped' },
          requestSessionById: (id) => log.push(`by id ${id}`),
          addReceiverActionListener: (listener) => {
            picked = listener;
          },
        },
      };
      win.__onGCastApiAvailable?.(available);
    },
    pick: () => picked({ friendlyName: 'Den TV' }, 'cast'),
    async start(id = 's1') {
      session = makeSession(id);
      answer?.yes();
      await Promise.resolve();
      return session;
    },
    async refuse(why: string) {
      answer?.no(why);
      await Promise.resolve();
      await Promise.resolve();
    },
    resume(id = 's1') {
      session = makeSession(id);
      changed({ sessionState: 'SESSION_RESUMED' });
      return session;
    },
    end(status: string) {
      if (session) session.status = status;
      session = null;
      changed({ sessionState: 'SESSION_ENDED' });
    },
  };
}

describe("Google's script", () => {
  it('is not asked for until the tap, and then once', () => {
    const g = setUp();
    g.sender.leave(1, true);
    g.sender.send({ type: 'hello', v: 1, client: 'me' });
    g.sender.rejoin(1, null);
    expect(g.scripts()).toHaveLength(0);
    g.sender.choose(1);
    expect(g.scripts().map((s) => s.src)).toEqual([CAST_SCRIPT]);
    g.arrive();
    g.sender.leave(1, false);
    g.sender.choose(2);
    expect(g.scripts()).toHaveLength(1);
    expect(g.log.filter((l) => l === 'list')).toHaveLength(2);
  });

  it('finds the TV again by itself, and only where it does not is the TV asked for by its id', () => {
    const at = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const look = () => {
      const g = setUp();
      at.mockReturnValue(1000);
      g.sender.rejoin(1, 's1');
      expect(g.scripts().length).toBeGreaterThan(0);
      g.arrive();
      g.sender.rejoin(1, 's1', true);
      expect(g.log.filter((l) => l.startsWith('by id'))).toEqual([]);
      expect(g.log[0]).toContain('"resumeSavedSession":false'); // that would be a second line too
      return g;
    };
    const found = look();
    found.resume();
    expect(found.said[0]).toEqual({ type: 'connected', attempt: 1, tv: 'Den TV', session: 's1' });
    at.mockReturnValue(1000 + JOIN_MS);
    found.sender.rejoin(1, 's1', true);
    expect(found.log.filter((l) => l.startsWith('by id'))).toEqual([]);
    const not = look();
    at.mockReturnValue(1000 + JOIN_MS);
    not.sender.rejoin(1, 's1', true);
    not.sender.rejoin(1, 's1', true);
    expect(not.log.filter((l) => l.startsWith('by id'))).toEqual(['by id s1']);
    at.mockRestore();
  });

  it('blocked, says so, and the next tap loads it again', () => {
    const g = setUp();
    g.sender.choose(1);
    g.scripts()[0]?.dispatchEvent(new Event('error'));
    expect(g.types()).toEqual(['no-script 1']);
    expect(g.scripts()).toHaveLength(0);
    g.sender.choose(2);
    expect(g.scripts()).toHaveLength(1);
  });

  it('in a browser that cannot cast is the same as none', () => {
    const g = setUp();
    g.sender.choose(1);
    g.arrive(false);
    expect(g.types()).toEqual(['no-script 1']);
  });

  it('arriving after it was given up opens no list', () => {
    const g = setUp();
    g.sender.choose(1);
    g.sender.leave(1, false);
    g.arrive();
    expect(g.log).not.toContain('list');
    expect(g.said).toEqual([]);
  });

  it('too slow for the tap, asks for a fresh one', () => {
    const g = setUp();
    g.sender.choose(1);
    g.active.isActive = false;
    g.arrive();
    expect(g.types()).toEqual(['needs-tap 1']);
    expect(g.log).not.toContain('list');
  });
});

describe('a session', () => {
  async function connected() {
    const g = setUp();
    g.sender.choose(1);
    g.arrive();
    g.pick();
    const session = await g.start();
    return { ...g, session };
  }

  it('is chosen, connects, and speaks', async () => {
    const g = await connected();
    g.session.say(STATE);
    g.session.say({ type: 'something else' });
    expect(g.types()).toEqual(['listing 1', 'chosen 1', 'connected 1', 'said 1']);
    g.sender.send({ type: 'hello', v: 1, client: 'me' });
    expect(g.log.at(-1)).toBe('send true {"type":"hello","v":1,"client":"me"}');
    expect(g.log[0]).toContain('"receiverApplicationId":"ABCD1234"');
  });

  it.each([
    ['cancel', 'closed 1'],
    ['receiver_unavailable', 'failed 1'],
  ])('not begun: %s', async (why, event) => {
    const g = setUp();
    g.sender.choose(1);
    g.arrive();
    await g.refuse(why);
    expect(g.types()).toEqual(['listing 1', event]);
  });

  it('that ends is told from a line that drops', async () => {
    const ended = await connected();
    ended.end('stopped');
    expect(ended.types().at(-1)).toBe('ended 1');
    const lost = await connected();
    lost.end('disconnected');
    expect(lost.types().at(-1)).toBe('lost 1');
    later();
    lost.sender.rejoin(1, 's1');
    expect(lost.log.at(-1)).toBe('by id s1');
    // Until it is found nothing can be said to it, and then it can be told to stop.
    const stop = { type: 'want', v: 1, client: 'me', n: 2, name: null } as const;
    lost.sender.send(stop);
    expect(lost.log.at(-1)).toBe('by id s1');
    lost.resume();
    lost.sender.send(stop);
    expect(lost.log.at(-1)).toContain('"name":null');
  });

  it('let go of is no news, and says nothing more', async () => {
    const g = await connected();
    const before = g.said.length;
    g.sender.leave(1, true);
    g.session.say(STATE);
    expect(g.log.at(-1)).toBe('end true');
    expect(g.said).toHaveLength(before);
  });

  it('that comes of a tap given up belongs to that tap, and only it can end it', async () => {
    const g = setUp();
    g.sender.choose(1);
    g.arrive();
    g.sender.leave(1, false);
    await g.start();
    expect(g.types()).toEqual(['listing 1', 'connected 1']);
    g.sender.leave(2, true);
    expect(g.log.some((l) => l.startsWith('end'))).toBe(false);
    g.sender.leave(1, false);
    expect(g.log.at(-1)).toBe('end false');
  });

  it('still there is found again without asking Google', async () => {
    const g = await connected();
    g.sender.rejoin(1, 's1');
    expect(g.types().at(-1)).toBe('connected 1');
    expect(g.log.some((l) => l.startsWith('by id'))).toBe(false);
  });

  it('that is slow to answer keeps its one line: beside a second, Android would bring no answer at all', async () => {
    const g = await connected();
    later();
    for (const again of [false, true, true, true]) {
      g.sender.send({ type: 'hello', v: 1, client: 'me' });
      g.sender.rejoin(1, 's1', again);
    }
    expect(g.log.some((l) => l.startsWith('by id'))).toBe(false);
    g.session.say(STATE);
    expect(g.types().at(-1)).toBe('said 1');
  });

  it('with a closed line is asked for afresh, and the new one is found though nobody reports it', async () => {
    const g = await connected();
    later();
    g.line.closed = true;
    g.sender.send({ type: 'hello', v: 1, client: 'me' });
    g.sender.rejoin(1, 's1');
    g.sender.rejoin(1, 's1', true); // it is on its way
    expect(g.log.filter((l) => l.startsWith('by id'))).toEqual(['by id s1']);
    g.line.closed = false;
    const fresh = g.quietly();
    later(2 * JOIN_MS);
    g.sender.rejoin(1, 's1', true);
    expect(g.log.filter((l) => l.startsWith('by id'))).toHaveLength(1);
    fresh.say(STATE);
    expect(g.types().slice(-2)).toEqual(['connected 1', 'said 1']);
  });

  it('with a closed line throws nothing, and is asked for afresh at once', async () => {
    const g = await connected();
    later();
    g.line.closed = true;
    g.sender.send({ type: 'hello', v: 1, client: 'me' });
    g.sender.rejoin(1, 's1');
    expect(g.log.at(-1)).toBe('by id s1');
    // The very same one may come back to life: it is spoken to again, and heard.
    g.line.closed = false;
    g.sender.send({ type: 'hello', v: 1, client: 'me' });
    g.sender.rejoin(1, 's1', true);
    expect(g.types().at(-1)).toBe('connected 1');
    g.session.say(STATE);
    expect(g.types().at(-1)).toBe('said 1');
  });

  it('says how loud the TV is, whoever turned it, and never sets it unasked', async () => {
    const g = await connected();
    g.session.turned(0.7);
    g.session.mute = true;
    g.session.turned(0.7);
    expect(g.volumes()).toEqual([0.4, 0.7, 0]);
    expect(g.log.some((l) => l.startsWith('volume'))).toBe(false);
  });

  it('says so where a phone cannot change it', async () => {
    const g = await connected();
    g.session.control = 'fixed';
    g.session.turned(1);
    expect(g.volumes().at(-1)).toBe('fixed');
  });

  describe('where the TV says it can be turned', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    async function turnable() {
      const g = await connected();
      g.sender.send({ type: 'hello', v: 1, client: 'me' });
      /** Asked for `level`, it is at `then`. Chrome on Android calls it a failure when nothing moved. */
      const ask = async (level: number, then: number) => {
        g.sender.turn(level);
        if (g.session.volume === then) g.unanswered();
        else g.answered(then);
        await vi.advanceTimersByTimeAsync(HEED_MS);
      };
      const level = () => g.volumes().at(-1);
      return { ...g, ask, level, hellos: () => g.log.filter((l) => l.includes('hello')).length };
    }

    it('and does not turn, it is not for a phone, until it moves after all', async () => {
      const g = await turnable();
      await g.ask(0.8, 0.4);
      expect(g.level()).toBe(0.4); // so far it may be the line
      expect(g.hellos()).toBe(2); // so it is asked for a word
      g.session.say(STATE);
      expect(g.level()).toBe('fixed');
      g.session.turned(0.4);
      expect(g.level()).toBe('fixed');
      g.session.turned(0.5);
      expect(g.level()).toBe(0.5);
    });

    it('and the line is gone, it is still for a phone', async () => {
      const g = await turnable();
      await g.ask(0.8, 0.4);
      await vi.advanceTimersByTimeAsync(PROOF_MS + 1);
      g.session.say(STATE); // back again, and what was asked never came there
      expect(g.level()).toBe(0.4);
      await g.ask(0.8, 0.4);
      g.sender.rejoin(1, 's1');
      g.session.say(STATE);
      expect(g.level()).toBe(0.4);
    });

    it('and turns, or was asked for next to nothing, or up and straight back, it is too', async () => {
      const g = await turnable();
      await g.ask(0.8, 0.8);
      g.session.say(STATE);
      expect(g.level()).toBe(0.8);
      await g.ask(0.75, 0.8);
      g.session.say(STATE);
      expect(g.level()).toBe(0.8);
      g.sender.turn(0.5);
      g.answered(0.5);
      await vi.advanceTimersByTimeAsync(HEED_MS / 2);
      await g.ask(0.8, 0.8);
      g.session.say(STATE);
      expect(g.level()).toBe(0.8);
      expect(g.hellos()).toBe(1);
    });
  });

  it('is turned one step at a time, and then to the last one asked for', async () => {
    const g = await connected();
    const before = g.volumes().length;
    for (const level of [0.5, 0.55, 0.6, 0.65]) g.sender.turn(level);
    const asked = () => g.log.filter((l) => l.startsWith('volume'));
    expect(asked()).toEqual(['volume 0.5']);
    g.answers.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(asked()).toEqual(['volume 0.5', 'volume 0.65']);
    expect(g.volumes()).toHaveLength(before); // its word for 0.5 is old by now
    g.answers.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(g.volumes().slice(before)).toEqual([0.65]);
  });

  it('comes out of mute when it is turned up, and only once it has the new level', async () => {
    const g = await connected();
    g.session.mute = true;
    g.sender.turn(0.3);
    await Promise.resolve();
    expect(g.log.at(-1)).toBe('volume 0.3'); // the old level underneath may be a loud one
    g.answers.shift()?.();
    await Promise.resolve();
    expect(g.log.slice(-2)).toEqual(['volume 0.3', 'mute false']);
  });

  it('looked for before the script has come is asked for once', () => {
    const g = setUp();
    g.sender.rejoin(1, 's1');
    g.sender.rejoin(1, 's1', true);
    g.sender.rejoin(1, 's1', true);
    g.arrive();
    expect(g.log.filter((l) => l.startsWith('options'))).toHaveLength(1);
    expect(g.log.filter((l) => l.startsWith('by id'))).toEqual([]);
  });
});

describe('the messages', () => {
  it("are read from text or an object, and nothing else is taken for the TV's", () => {
    expect(readTvState(STATE)).toEqual(STATE);
    expect(readTvState(JSON.stringify(STATE))).toEqual(STATE);
    const wrong = [
      'no',
      null,
      [],
      { ...STATE, type: 'want' },
      { ...STATE, status: 'dancing' },
      { ...STATE, name: null },
      { ...STATE, rev: '1' },
      { ...STATE, acks: null },
    ];
    for (const message of wrong) expect(readTvState(message)).toBeNull();
  });

  it('that do not say whether others take part are read as if they do', () => {
    const { others: _, ...rest } = STATE;
    expect(readTvState(rest)?.others).toBe(true);
    expect(readTvState({ ...STATE, status: 'silent' })?.name).toBeNull();
  });

  it("of a phone's are read, and nothing else", () => {
    const want = { type: 'want', v: 1, client: 'me', n: 3, name: null };
    expect(readPhoneMessage(want)).toEqual(want);
    // As a Stop comes from Chrome on Android, which leaves out what is null.
    const { name: _, ...bare } = want;
    expect(readPhoneMessage(JSON.stringify(bare))).toEqual(want);
    for (const message of [{ ...want, name: '' }, { ...want, client: '' }, { type: 'hello' }]) {
      expect(readPhoneMessage(message)).toBeNull();
    }
  });
});
