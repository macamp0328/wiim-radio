import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEvent } from '../api';
import { createTvAudio, FADE_MS, GONE_MS, REST_MS, SLOW_MS, SPARE_MS } from './audio';

/** Enough of an audio element. */
class Speaker {
  static made: Speaker[] = [];
  static refuses: DOMException | null = null;
  preload = '';
  muted = false;
  volume = 1;
  paused = true;
  ended = false;
  currentTime = 0;
  /** Where what is ready to play ends, or none told. */
  end: number | null = null;
  get buffered() {
    return { length: this.end === null ? 0 : 1, end: () => this.end };
  }
  src = '';
  private heard = new Map<string, () => void>();
  constructor() {
    Speaker.made.push(this);
  }
  addEventListener(type: string, fn: () => void) {
    this.heard.set(type, fn);
  }
  fire(...types: string[]) {
    for (const type of types) this.heard.get(type)?.();
  }
  getAttribute() {
    return this.src || null;
  }
  removeAttribute() {
    this.src = '';
    this.fire('error'); // as a real one may
  }
  load() {}
  play() {
    this.paused = false;
    return Speaker.refuses ? Promise.reject(Speaker.refuses) : Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.fire('pause');
  }
}

const URL_A = 'https://a.example/live';
const at = (n: number) => Speaker.made[n] as Speaker;
/** How many streams are open: what a station's server would count. */
const open = () => Speaker.made.filter((s) => s.src).length;
const loud = () => Speaker.made.filter((s) => s.src && !s.muted && !s.paused).length;

beforeEach(() => {
  vi.useFakeTimers();
  Speaker.made = [];
  Speaker.refuses = null;
  vi.stubGlobal('Audio', Speaker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function playing() {
  const audio = createTvAudio();
  const events: AudioEvent[] = [];
  audio.subscribe((e) => events.push(e));
  await audio.play(URL_A);
  at(0).fire('playing');
  expect(events.splice(0)).toEqual(['playing']);
  return { audio, events };
}

describe("the TV's speaker", () => {
  it('plays one stream, and starts no spare while all is well', async () => {
    await playing();
    vi.advanceTimersByTime(SLOW_MS * 10);
    expect(open()).toBe(1);
    expect(at(0).muted).toBe(false);
  });

  it('has a spare going before the sound runs out, and nobody hears the change', async () => {
    const { events } = await playing();
    at(0).fire('stalled');
    expect(open()).toBe(2);
    expect(at(1)).toMatchObject({ src: URL_A, muted: true, paused: false });
    at(1).fire('playing');
    expect(at(1).muted).toBe(true); // the first still has something to play
    expect(loud()).toBe(1);
    at(0).fire('waiting');
    expect(at(1).muted).toBe(false);
    expect([open(), loud()]).toEqual([1, 1]);
    expect(events).toEqual(['playing']); // never "waiting"
  });

  it('changes over while the first still sounds, when its line stays quiet', async () => {
    const { audio, events } = await playing();
    at(0).fire('stalled');
    at(1).fire('playing');
    vi.advanceTimersByTime(GONE_MS - 1);
    expect(at(1).muted).toBe(true);
    vi.advanceTimersByTime(1);
    expect(at(1).muted).toBe(false);
    expect(loud()).toBe(2); // for a moment, so that there is no gap
    vi.advanceTimersByTime(FADE_MS);
    expect(at(0).volume).toBe(0);
    expect([open(), loud()]).toEqual([1, 1]);
    expect(events).toEqual(['playing']);
    expect(audio.trail().join()).toMatch(/1 main stalled.*2 main takes over in time/);
  });

  /** The stream plays on for so long, and its line brings more or does not. */
  const goesOn = (n: number, ms: number, line: 'flows' | 'gone') => {
    for (let t = 0; t < ms; t += 100) {
      at(n).currentTime += 0.1;
      if (line === 'flows') at(n).end = at(n).currentTime + 2.3;
      vi.advanceTimersByTime(100);
    }
  };

  it('sees the sound draining away, and changes over before it is gone, with no word from the browser', async () => {
    const { audio, events } = await playing();
    goesOn(0, 60_000, 'flows');
    expect(open()).toBe(1);
    goesOn(0, 700, 'gone');
    expect(open()).toBe(2);
    at(1).fire('playing');
    goesOn(0, 700, 'gone');
    expect(at(1).muted).toBe(true); // there is enough left
    goesOn(0, 600, 'gone');
    expect(at(1).muted).toBe(false);
    vi.advanceTimersByTime(FADE_MS);
    expect([open(), loud()]).toEqual([1, 1]);
    expect(events).toEqual(['playing']);
    expect(audio.trail().join()).toMatch(/main drains.*takes over in time/);
  });

  it('asks once in a quiet spell when the station refuses a second stream', async () => {
    const { events } = await playing();
    goesOn(0, 1000, 'flows');
    goesOn(0, 700, 'gone');
    at(1).fire('error');
    goesOn(0, 1300, 'gone');
    expect(Speaker.made).toHaveLength(2);
    at(0).fire('waiting'); // and once more when the sound is gone
    expect(Speaker.made).toHaveLength(3);
    expect(events).toEqual(['waiting']);
  });

  it('asks again in the next quiet spell', async () => {
    await playing();
    goesOn(0, 1000, 'flows');
    goesOn(0, 700, 'gone');
    at(1).fire('error');
    goesOn(0, 1000, 'flows');
    goesOn(0, 700, 'gone');
    expect(Speaker.made).toHaveLength(3);
  });

  it('is not troubled by a line that brings its sound in lumps', async () => {
    await playing();
    for (let n = 0; n < 50; n++) {
      goesOn(0, 100, 'flows');
      goesOn(0, 400, 'gone');
    }
    expect(Speaker.made).toHaveLength(1);
  });

  it('or as soon as the second one plays, if that is later', async () => {
    await playing();
    at(0).fire('stalled');
    vi.advanceTimersByTime(GONE_MS);
    expect(loud()).toBe(1);
    at(1).fire('playing');
    expect(at(1).muted).toBe(false);
  });

  it('keeps a spare whose time is up while the line is in doubt', async () => {
    await playing();
    at(0).fire('stalled');
    at(1).fire('playing');
    at(0).fire('progress');
    vi.advanceTimersByTime(SPARE_MS - 1000);
    at(0).fire('stalled');
    vi.advanceTimersByTime(GONE_MS);
    expect(Speaker.made).toHaveLength(2);
    expect(at(1).muted).toBe(false);
  });

  it('has a spare for a line that is gone, also when one was let go just now', async () => {
    await playing();
    at(0).fire('stalled', 'progress');
    vi.advanceTimersByTime(SPARE_MS);
    at(0).fire('stalled');
    expect(open()).toBe(1);
    vi.advanceTimersByTime(GONE_MS);
    expect(open()).toBe(2);
  });

  it.each(['stop', 'pause'] as const)(
    '%s in the middle of a change leaves nothing sounding',
    async (how) => {
      const { audio } = await playing();
      at(0).fire('stalled');
      at(1).fire('playing');
      vi.advanceTimersByTime(GONE_MS);
      audio[how]();
      expect(loud()).toBe(0);
      vi.advanceTimersByTime(SLOW_MS * 10);
      expect(loud()).toBe(0);
    },
  );

  it('takes the spare as soon as it plays when the sound is gone already', async () => {
    const { events } = await playing();
    at(0).fire('waiting');
    expect(events.splice(0)).toEqual(['waiting']);
    at(1).fire('playing');
    expect(events).toEqual(['playing']);
    expect([open(), loud()]).toEqual([1, 1]);
  });

  it('does it again for the next drop, and the one after', async () => {
    const { events } = await playing();
    for (let n = 0; n < 5; n++) {
      at(n).fire('stalled');
      at(n + 1).fire('playing');
      at(n).fire('waiting');
    }
    expect(Speaker.made).toHaveLength(6);
    expect(events).toEqual(Array(5).fill('playing'));
    expect([open(), loud()]).toEqual([1, 1]);
  });

  it('lets go of a spare nobody needed, and leaves the station in peace for a while', async () => {
    await playing();
    at(0).fire('stalled');
    at(1).fire('playing');
    at(0).fire('progress'); // it was only a hiccup
    vi.advanceTimersByTime(SPARE_MS);
    expect(open()).toBe(1);
    at(0).fire('stalled');
    expect(open()).toBe(1);
    vi.advanceTimersByTime(REST_MS);
    at(0).fire('stalled');
    expect(open()).toBe(2);
  });

  it('but a sound that ran out gets one at any time', async () => {
    await playing();
    at(0).fire('stalled', 'progress');
    vi.advanceTimersByTime(SPARE_MS);
    at(0).fire('waiting');
    expect(open()).toBe(2);
  });

  it.each(['error', 'ended'])(
    'brings the sound back after %s, and says so only if it cannot',
    async (how) => {
      const { events } = await playing();
      at(0).fire(how);
      expect(events.splice(0)).toEqual(['waiting']);
      at(1).fire('playing');
      expect(events.splice(0)).toEqual(['playing']);
      at(1).fire(how);
      at(2).fire('error');
      expect(events).toEqual(['waiting', 'error']);
    },
  );

  it('a spare that fails is no news while the first one plays', async () => {
    const { events } = await playing();
    at(0).fire('stalled');
    at(1).fire('error');
    expect(events).toEqual([]);
    expect([open(), loud()]).toEqual([1, 1]);
  });

  it('gives a station that is slow to start a second try, and the first to sound wins', async () => {
    for (const winner of [0, 1]) {
      Speaker.made = [];
      const audio = createTvAudio();
      await audio.play(URL_A);
      vi.advanceTimersByTime(SLOW_MS - 1);
      expect(open()).toBe(1);
      vi.advanceTimersByTime(1);
      expect(open()).toBe(2);
      at(winner).fire('playing');
      expect(at(winner)).toMatchObject({ src: URL_A, muted: false });
      expect([open(), loud()]).toEqual([1, 1]);
      audio.stop();
    }
  });

  it('a new station silences the old one and its spare at once', async () => {
    const { audio, events } = await playing();
    at(0).fire('stalled');
    await audio.play('https://b.example/live');
    expect(Speaker.made.filter((s) => s.src).map((s) => s.src)).toEqual(['https://b.example/live']);
    at(0).fire('playing', 'waiting', 'error', 'ended', 'pause');
    at(1).fire('playing');
    expect(events).toEqual([]);
  });

  it.each(['stop', 'pause'] as const)('%s ends every stream it does not need', async (how) => {
    const { audio, events } = await playing();
    at(0).fire('stalled');
    at(1).fire('playing');
    audio[how]();
    vi.advanceTimersByTime(SLOW_MS * 10);
    expect(loud()).toBe(0);
    expect(open()).toBe(how === 'pause' ? 1 : 0);
    expect(events).toEqual(how === 'pause' ? ['paused'] : []);
  });

  it.each(['the TV', 'the store'])(
    'paused by %s, it stays silent whatever the line does',
    async (who) => {
      const { audio, events } = await playing();
      if (who === 'the store') audio.pause();
      else at(0).pause();
      expect(events.splice(0)).toEqual(['paused']);
      // The first was on its way before the pause.
      at(0).fire('playing', 'stalled', 'waiting', 'error', 'ended');
      vi.advanceTimersByTime(REST_MS * 2);
      expect(Speaker.made).toHaveLength(1);
      expect(events).toEqual([]);
      // Play is a new stream, with a spare when it needs one.
      await audio.play(URL_A);
      at(1).fire('playing', 'error');
      at(2).fire('playing');
      expect(events).toEqual(['playing', 'waiting', 'playing']);
      expect([open(), loud()]).toEqual([1, 1]);
    },
  );

  it('given up before a sound came, it stays silent too', async () => {
    const audio = createTvAudio();
    await audio.play(URL_A);
    vi.advanceTimersByTime(SLOW_MS);
    audio.pause();
    at(1).fire('playing');
    at(0).fire('error');
    vi.advanceTimersByTime(REST_MS * 2);
    expect(Speaker.made).toHaveLength(2);
    expect(loud()).toBe(0);
  });

  it("a player started again from the TV's side has its spare again", async () => {
    const { events } = await playing();
    at(0).pause();
    await at(0).play();
    at(0).fire('playing', 'waiting');
    at(1).fire('playing');
    expect(events).toEqual(['paused', 'playing', 'waiting', 'playing']);
    expect([open(), loud()]).toEqual([1, 1]);
  });

  it('passes on a "no" from the browser, and lets the stream itself say any other', async () => {
    const audio = createTvAudio();
    Speaker.refuses = new DOMException('no', 'NotAllowedError');
    await expect(audio.play(URL_A)).rejects.toThrow('no');
    Speaker.refuses = new DOMException('no', 'NotSupportedError');
    await expect(audio.play(URL_A)).resolves.toBeUndefined();
  });

  it('knows how much was lost of the stream that is heard now', async () => {
    const { audio } = await playing();
    vi.advanceTimersByTime(10_000);
    at(0).currentTime = 8;
    expect(audio.late()).toBeCloseTo(2);
    at(0).fire('waiting');
    vi.advanceTimersByTime(3000);
    at(1).currentTime = 2;
    at(1).fire('playing');
    expect(audio.late()).toBeCloseTo(1);
  });
});
