import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEvent } from '../api';
import { createTvSpeaker } from './speaker';
import {
  AMPLE_QUIET_MS,
  CUT_BYTES,
  DEEP_QUIET_MS,
  GIVE_UP_MS,
  KEEP_S,
  NEXT_MS,
  QUIET_MS,
  START_S,
} from './stream';

/** One frame of AAC at 7350 Hz. */
const FRAME = 557;
/** Bytes a second. */
const RATE = (FRAME * 7350) / 1024;
const TICK = 200;
/** How far away the bytes of the other encoder are. */
const SHIFT = 777_000;

/** What the station sends, at any place of its day: frames of AAC with noise in them. */
function air(from: number, to: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(to - from);
  for (let i = from; i < to; i++) {
    const at = i % FRAME;
    const header = [0xff, 0xf1, 0x70, 0x80, FRAME >> 3, ((FRAME & 7) << 5) | 0x1f, 0xfc][at];
    out[i - from] = header ?? (Math.imul(i ^ (i >>> 7), 2_654_435_761) >>> 24) % 255;
  }
  return out;
}

interface Call {
  quiet: boolean;
  end(): void;
  aborted: boolean;
  url: string;
  range: string | undefined;
}
const station = {
  calls: [] as Call[],
  /** Seconds sent at once to whoever connects. */
  ahead: 8,
  advert: 0,
  kind: 'audio/aac',
  refuses: (_n: number) => false,
  /** From another encoder: the same sound in other bytes. */
  other: false,
  /** Ends every line after so many bytes. */
  cut: 0,
};
const byteNow = () => Math.floor((performance.now() / 1000) * RATE) + 1_000_000;

function connect(url: string, { signal, headers }: RequestInit): Promise<Response> {
  const n = station.calls.length;
  let timer: ReturnType<typeof setInterval>;
  const range = (headers as Record<string, string> | undefined)?.Range;
  const call: Call = { quiet: false, end: () => {}, aborted: false, url, range };
  station.calls.push(call);
  if (station.refuses(n)) return Promise.reject(new TypeError('Failed to fetch'));
  const shift = station.other && n ? SHIFT : 0;
  const body = new ReadableStream<Uint8Array>({
    start(to) {
      let at = byteNow() - Math.floor(station.ahead * RATE);
      const send = () => {
        if (call.quiet) return;
        const now = byteNow();
        if (now > at) to.enqueue(air(at + shift, now + shift));
        at = now;
      };
      if (station.cut) {
        to.enqueue(air(byteNow() - station.cut, byteNow()));
        // The end comes a little after the sound, long enough for the speaker to have looked at what it has.
        setTimeout(() => to.close(), 200);
        return;
      }
      if (station.advert) to.enqueue(new Uint8Array(Math.floor(station.advert * RATE)).fill(n + 1));
      send();
      timer = setInterval(send, TICK);
      call.end = () => {
        clearInterval(timer);
        to.close();
      };
      signal?.addEventListener('abort', () => {
        call.aborted = true;
        clearInterval(timer);
        to.error(new DOMException('', 'AbortError'));
      });
    },
  });
  return Promise.resolve(new Response(body, { headers: { 'Content-Type': station.kind } }));
}

class Events {
  private heard = new Map<string, (() => void)[]>();
  addEventListener(type: string, fn: () => void) {
    this.heard.set(type, [...(this.heard.get(type) ?? []), fn]);
  }
  fire(type: string) {
    for (const fn of this.heard.get(type) ?? []) fn();
  }
}

class Buffer extends Events {
  mode = 'segments';
  updating = false;
  got: Uint8Array[] = [];
  start = 0;
  end = 0;
  aborts = 0;
  get buffered() {
    return { length: this.end > this.start ? 1 : 0, start: () => this.start, end: () => this.end };
  }
  private work(does: () => void) {
    this.updating = true;
    queueMicrotask(() => {
      does();
      this.updating = false;
      this.fire('updateend');
    });
  }
  appendBuffer(bytes: Uint8Array) {
    if (this.updating) throw new DOMException('', 'InvalidStateError');
    this.work(() => {
      this.got.push(bytes);
      this.end += bytes.length / RATE;
    });
  }
  remove(_: number, to: number) {
    this.work(() => {
      this.start = to;
    });
  }
  abort() {
    this.aborts++;
  }
}

class Source extends Events {
  static isTypeSupported = (kind: string) => ['audio/aac', 'audio/mpeg'].includes(kind);
  static last: Source;
  buffer = new Buffer();
  constructor() {
    super();
    Source.last = this;
  }
  addSourceBuffer() {
    return this.buffer;
  }
}

/** An audio element that plays what is ready, and says when it runs dry. */
class Speaker extends Events {
  static made: Speaker[] = [];
  static refuses: DOMException | null = null;
  paused = true;
  muted = false;
  ended = false;
  volume = 1;
  preload = '';
  currentTime = 0;
  private sounds = false;
  private at = '';
  private clock = setInterval(() => this.tick(), 50);
  constructor() {
    super();
    Speaker.made.push(this);
  }
  get src() {
    return this.at;
  }
  set src(to: string) {
    this.at = to;
    if (to.startsWith('blob:')) queueMicrotask(() => Source.last.fire('sourceopen'));
  }
  get buffered() {
    return this.src.startsWith('blob:') ? Source.last.buffer.buffered : { length: 0, end: () => 0 };
  }
  private tick() {
    if (this.paused || !this.src.startsWith('blob:')) return;
    const left = Source.last.buffer.end - this.currentTime;
    if (left > 0.05) {
      if (!this.sounds) this.fire('playing');
      this.sounds = true;
      this.currentTime += 0.05;
    } else if (this.sounds) {
      this.sounds = false;
      this.fire('waiting');
    }
  }
  play() {
    if (Speaker.refuses) return Promise.reject(Speaker.refuses);
    const was = this.paused;
    this.paused = false;
    if (was) this.fire('play');
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.sounds = false;
    this.fire('pause');
  }
  getAttribute() {
    return this.at || null;
  }
  removeAttribute() {
    this.at = '';
    clearInterval(this.clock);
    this.fire('error');
  }
  load() {}
}

const player = () => Source.last.buffer;
const call = (n: number) => station.calls[n] as Call;
const last = () => station.calls.at(-1) as Call;
const open = () => station.calls.filter((c) => !c.aborted).length;
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** The player got one unbroken piece of what was on the air. */
function unbroken(): boolean {
  const all = player().got.flatMap((piece) => [...piece]);
  // Where it began: the first call's oldest byte.
  const whole = air(began, began + all.length);
  return all.every((byte, i) => byte === whole[i]);
}
let began = 0;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
  });
  // A page is never at its very first millisecond when somebody casts to it.
  vi.advanceTimersByTime(5000);
  Object.assign(station, {
    calls: [],
    ahead: 8,
    advert: 0,
    kind: 'audio/aac',
    refuses: () => false,
    other: false,
    cut: 0,
  });
  Speaker.made = [];
  Speaker.refuses = null;
  vi.stubGlobal('Audio', Speaker);
  vi.stubGlobal('MediaSource', Source);
  vi.stubGlobal('fetch', connect);
  // Only these two: the test runner itself needs the rest of it.
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function playing(url = 'https://a.example/live') {
  const audio = createTvSpeaker();
  const events: AudioEvent[] = [];
  audio.subscribe((e) => events.push(e));
  began = byteNow() - Math.floor(station.ahead * RATE);
  const asked = audio.play(url);
  asked.catch(() => {});
  await pass(6000);
  await asked;
  expect(events.splice(0)).toEqual(['playing']);
  return { audio, events };
}

describe("the TV's speaker, where it may read the stream", () => {
  it('plays one line, and keeps all that the station sends ahead', async () => {
    await playing();
    await pass(60_000);
    expect(station.calls).toHaveLength(1);
    expect(player().mode).toBe('sequence');
    expect(player().end - (Speaker.made.at(-1) as Speaker).currentTime).toBeGreaterThan(7);
    expect(unbroken()).toBe(true);
  });

  const WORLD = 'https://playerservices.streamtheworld.com/api/livestream-redirect/X.aac';

  it.each([
    [WORLD, 'bytes=0-'],
    ['https://14133.live.streamtheworld.com:443/X.aac', 'bytes=0-'],
    ['https://a.example/live', undefined],
  ])('asks for %s with the range %s', async (url, range) => {
    await playing(url);
    expect(station.calls.map((c) => [c.url, c.range])).toEqual([[url, range]]);
  });

  it('asks StreamTheWorld without a range, when a browser is refused for sending one', async () => {
    station.refuses = (n) => n === 0;
    await playing(WORLD);
    expect(station.calls.map((c) => c.range)).toEqual(['bytes=0-', undefined]);
    expect(Speaker.made.filter((s) => s.src.startsWith('https:'))).toHaveLength(0);
  });

  it('joins a new line at the byte each time the old one stops, and nobody hears of it', async () => {
    const { audio, events } = await playing();
    for (let n = 0; n < 6; n++) {
      await pass(15_000);
      last().quiet = true;
    }
    await pass(10_000);
    expect(station.calls).toHaveLength(7);
    expect(open()).toBe(1);
    expect(events).toEqual([]);
    expect(unbroken()).toBe(true);
    expect(
      audio
        .trail()
        .join('\n')
        .match(/joined after/g),
    ).toHaveLength(6);
  });

  it.each([
    ['an advert in front of it', () => Object.assign(station, { advert: 12 })],
    ['a line that ends', () => {}],
  ])('joins past %s', async (how, set) => {
    const { events } = await playing();
    set();
    if (how.includes('ends')) call(0).end();
    else call(0).quiet = true;
    await pass(20_000);
    expect(events).toEqual([]);
    expect(open()).toBe(1);
    expect(player().aborts).toBe(0);
    expect(unbroken()).toBe(true);
  });

  it('leaves a line alone that only paused for a moment', async () => {
    await playing();
    call(0).quiet = true;
    await pass(QUIET_MS - 200);
    call(0).quiet = false;
    await pass(5000);
    expect(station.calls).toHaveLength(1);
  });

  it('waits longer when there is plenty in hand', async () => {
    station.ahead = 16;
    await playing();
    call(0).quiet = true;
    await pass(AMPLE_QUIET_MS - 300);
    expect(station.calls).toHaveLength(1);
    await pass(1000);
    expect(station.calls).toHaveLength(2);
    expect(unbroken()).toBe(true);
  });

  it('opens no spare line for a station that sends its sound in lumps (WYEP)', async () => {
    station.ahead = 30;
    await playing();
    for (let lump = 0; lump < 10; lump++) {
      call(0).quiet = true;
      await pass(3300);
      call(0).quiet = false;
      await pass(2700);
    }
    expect(station.calls).toHaveLength(1);
    expect(unbroken()).toBe(true);
  });

  it('still joins a new line in good time when one with plenty in hand has really stopped', async () => {
    station.ahead = 30;
    await playing();
    call(0).quiet = true;
    await pass(DEEP_QUIET_MS - 300);
    expect(station.calls).toHaveLength(1);
    await pass(1000);
    expect(station.calls).toHaveLength(2);
    await pass(20_000);
    expect(open()).toBe(1);
    expect(unbroken()).toBe(true);
  });

  it('starts later for a station that sends little ahead, and then joins it in time too', async () => {
    station.ahead = 2;
    const audio = createTvSpeaker();
    const events: AudioEvent[] = [];
    audio.subscribe((e) => events.push(e));
    began = byteNow() - Math.floor(station.ahead * RATE);
    void audio.play('https://a.example/live');
    await pass((START_S - 2) * 1000 - 300);
    expect(events).toEqual([]);
    await pass(1000);
    expect(events.splice(0)).toEqual(['playing']);
    await pass(10_000);
    call(0).quiet = true;
    await pass(10_000);
    expect(events).toEqual([]);
    expect(unbroken()).toBe(true);
  });

  it.each([
    ['8 s ahead', 8, 0],
    ['30 s ahead', 30, 0],
    ['an advert in front', 8, 15],
    ['nothing ahead', 0.2, 0],
  ])('goes on about where it was when the bytes are not the same: %s', async (_, ahead, advert) => {
    const { audio, events } = await playing();
    Object.assign(station, { other: true, ahead, advert });
    const late = audio.late() as number;
    const old = player();
    call(0).quiet = true;
    const stopped = byteNow();
    await pass(6000);
    const pieces = old.got.length;
    await pass(20_000);
    expect(events).toEqual([]);
    expect(player().aborts).toBe(1);
    expect(open()).toBe(1);
    expect(audio.trail().join()).toContain('joined with a hop');
    // Where on the air the first piece of the new line is from
    const first = old.got[pieces] as Uint8Array;
    const place = [...air(stopped - 40 * RATE, stopped + 20 * RATE).keys()].find((i) => {
      const at = Math.floor(stopped - 40 * RATE) + SHIFT + i;
      return first.subarray(0, 40).every((byte, n) => byte === air(at + n, at + n + 1)[0]);
    }) as number;
    const off = (Math.floor(stopped - 40 * RATE) + place - stopped) / RATE;
    // Of a line that sends nothing ahead, what it did not bring is lost: about as long as it took to ask for it.
    if (ahead > 1) expect(Math.abs(off)).toBeLessThan(0.5);
    else expect(off).toBeGreaterThan(0.5);
    expect(audio.late()).toBeCloseTo(ahead > 1 ? late : Math.max(0, late - off), 0);
  });

  it('asks a station that refuses again, but not ten times a second', async () => {
    const { events } = await playing();
    station.refuses = (n) => n < 4;
    call(0).quiet = true;
    await pass(6000);
    expect(station.calls.length).toBe(5);
    expect(events).toEqual([]);
    expect(unbroken()).toBe(true);
  });

  it('says so when the sound is gone, and gives up in the end', async () => {
    const { events } = await playing();
    station.refuses = () => true;
    call(0).quiet = true;
    await pass(12_000);
    expect(events).toEqual(['waiting']);
    await pass(GIVE_UP_MS);
    expect(events).toEqual(['waiting', 'error']);
    const { length } = station.calls;
    await pass(60_000);
    expect(station.calls).toHaveLength(length);
  });

  it('is back as soon as a line comes, after a silence', async () => {
    const { events } = await playing();
    station.refuses = () => true;
    call(0).quiet = true;
    await pass(11_000);
    station.refuses = () => false;
    await pass(5000);
    expect(events).toEqual(['waiting', 'playing']);
  });

  it('forgets what was heard long ago', async () => {
    await playing();
    await pass(200_000);
    const now = (Speaker.made.at(-1) as Speaker).currentTime;
    expect(player().start).toBeGreaterThan(now - KEEP_S * 2 - 5);
  });

  it.each(['stop', 'pause'] as const)(
    '%s ends every line, also in the middle of a join',
    async (how) => {
      const { audio, events } = await playing();
      station.other = true; // nothing to join at, so both lines stay open
      call(0).quiet = true;
      await pass(QUIET_MS + 500);
      expect(open()).toBe(2);
      audio[how]();
      await pass(30_000);
      expect(open()).toBe(0);
      expect(events).toEqual(how === 'pause' ? ['paused'] : []);
      expect(Speaker.made.filter((s) => !s.paused)).toHaveLength(0);
    },
  );

  it('a new station takes the place of the old one at once', async () => {
    const { audio, events } = await playing();
    const next = audio.play('https://b.example/live');
    expect(call(0).aborted).toBe(true);
    await pass(6000);
    await next;
    expect(events).toEqual(['playing']);
    expect(open()).toBe(1);
  });

  it('a station that was asked for and replaced before it sounded says so', async () => {
    const audio = createTvSpeaker();
    const first = audio.play('https://a.example/live');
    const said = expect(first).rejects.toThrow('took its place');
    void audio.play('https://b.example/live');
    await said;
  });

  it('plays again after a pause from the TV itself', async () => {
    const { audio, events } = await playing();
    const late = audio.late() as number;
    const el = Speaker.made.at(-1) as Speaker;
    el.pause();
    await pass(60_000);
    expect(open()).toBe(0);
    await el.play();
    await pass(12_000);
    expect(events[0]).toBe('paused');
    expect(events.at(-1)).toBe('playing');
    expect(open()).toBe(1);
    // The minute that was never heard is not still to come: the song on the screen goes by this.
    expect(audio.trail().join()).toContain('joined with a hop');
    expect(Math.abs((audio.late() as number) - late)).toBeLessThan(1);
  });

  it('passes on a "no" from the browser', async () => {
    Speaker.refuses = new DOMException('no', 'NotAllowedError');
    const audio = createTvSpeaker();
    const said = expect(audio.play('https://a.example/live')).rejects.toThrow('no');
    await pass(3000);
    await said;
    expect(open()).toBe(0);
  });

  it('knows how much was lost', async () => {
    const { audio } = await playing();
    await pass(20_000);
    const before = audio.late() as number;
    expect(before).toBeLessThan(1);
    call(0).quiet = true;
    await pass(10_000);
    expect(audio.late()).toBeCloseTo(before, 0);
  });
});

describe('where it may not', () => {
  /** The two players of `audio.ts` play the station's own address. */
  const pair = () => Speaker.made.filter((s) => s.src.startsWith('https:'));

  it.each([
    ['refuses pages', () => Object.assign(station, { refuses: () => true })],
    ['sends another kind of sound', () => Object.assign(station, { kind: 'audio/flac' })],
  ])('an ordinary player plays a station that %s', async (_, set) => {
    set();
    const audio = createTvSpeaker();
    const events: AudioEvent[] = [];
    audio.subscribe((e) => events.push(e));
    await Promise.all([audio.play('https://a.example/live'), pass(3000)]);
    expect(pair()).toHaveLength(1);
    pair()[0]?.fire('playing');
    expect(events).toEqual(['playing']);
    audio.stop();
    expect(pair()).toHaveLength(0);
  });

  it('one that lets pages read it from some of its servers is asked twice', async () => {
    station.refuses = (n) => n === 0;
    await playing();
    expect(station.calls).toHaveLength(2);
    expect(pair()).toHaveLength(0);
  });

  it('StreamTheWorld that cuts the line all the same is left to an ordinary player, at once', async () => {
    Object.assign(station, { cut: CUT_BYTES, refuses: (n: number) => n === 0 });
    const audio = createTvSpeaker();
    const url = 'https://playerservices.streamtheworld.com/api/livestream-redirect/X.aac';
    await Promise.all([audio.play(url), pass(500)]);
    expect(station.calls).toHaveLength(2);
    expect(pair().map((s) => s.src)).toEqual([url]);
    audio.stop();
  });

  it('a stop while the station is still asked leaves nothing sounding', async () => {
    station.refuses = () => true;
    const audio = createTvSpeaker();
    const said = expect(audio.play('https://a.example/live')).rejects.toThrow();
    audio.stop();
    await said;
    await pass(NEXT_MS * 3);
    expect(Speaker.made.filter((s) => s.src)).toHaveLength(0);
  });

  it('a browser that cannot do it has the two players', async () => {
    vi.stubGlobal('MediaSource', undefined);
    const audio = createTvSpeaker();
    await audio.play('https://a.example/live');
    expect(pair()).toHaveLength(1);
    expect(station.calls).toHaveLength(0);
  });
});
