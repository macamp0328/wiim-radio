import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AudioEvent, createBrowserAudio, silence } from './audio';

/** Enough of an audio element: it keeps its listeners and says whether it is paused. */
class Speaker {
  static made: Speaker[] = [];
  preload = '';
  loop = false;
  paused = true;
  ended = false;
  private heard = new Map<string, () => void>();
  constructor(public src = '') {
    Speaker.made.push(this);
  }
  addEventListener(type: string, fn: () => void) {
    this.heard.set(type, fn);
  }
  fire(type: string) {
    this.heard.get(type)?.();
  }
  getAttribute() {
    return this.src || null;
  }
  removeAttribute() {
    this.src = '';
  }
  volume = 1;
  /** The volume in force each time a stream was asked for. */
  asked: number[] = [];
  load() {
    this.asked.push(this.volume);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const made = URL.createObjectURL;

beforeEach(() => {
  Speaker.made = [];
  vi.stubGlobal('Audio', Speaker);
  URL.createObjectURL = () => 'blob:silence';
});

afterEach(() => {
  vi.unstubAllGlobals();
  URL.createObjectURL = made;
});

async function dropped() {
  const audio = createBrowserAudio();
  const events: AudioEvent[] = [];
  audio.subscribe((e) => events.push(e));
  await audio.play('https://example.test/stream');
  audio.bridge();
  const [stream, quiet] = Speaker.made as [Speaker, Speaker];
  return { audio, events, stream, quiet };
}

describe('the silence that holds the lock screen', () => {
  it('is a WAV long enough for a player, with no sound in it', async () => {
    const bytes = new Uint8Array(await silence().arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF');
    expect(bytes).toHaveLength(44 + 10 * 8000);
    expect(bytes.slice(44).every((b) => b === 128)).toBe(true);
  });

  it('plays round and round in an element of its own, until the stream is back', async () => {
    const { events, stream, quiet } = await dropped();
    expect(quiet.src).toBe('blob:silence');
    expect(quiet.loop).toBe(true);
    expect(quiet.paused).toBe(false);
    stream.fire('playing');
    expect(quiet.paused).toBe(true);
    quiet.fire('pause'); // our own pause says nothing
    expect(events).toEqual(['playing']);
  });

  it.each(['pause', 'stop'] as const)('ends at %s', async (how) => {
    const { audio, events, quiet } = await dropped();
    audio[how]();
    expect(quiet.paused).toBe(true);
    quiet.fire('pause');
    expect(events).toEqual([]);
  });

  it('gives way to a call, and stays quiet when the sound is handed back', async () => {
    const { events, stream, quiet } = await dropped();
    quiet.pause(); // the browser's doing, not ours
    quiet.fire('pause');
    expect(events).toEqual(['paused']);
    expect(stream.paused).toBe(true); // the try in hand is stopped too
    await quiet.play(); // the browser again, after the call
    quiet.fire('playing');
    expect(quiet.paused).toBe(true);
  });
});

describe('the volume of the stream', () => {
  it('is set before the stream is asked for, and is full again for the next one', async () => {
    const audio = createBrowserAudio();
    await audio.play('https://example.test/loud', 0.4);
    await audio.play('https://example.test/other');
    const [stream] = Speaker.made as [Speaker];
    expect(stream.asked).toEqual([0.4, 1]);
  });

  it('changes on the stream as it runs, with nothing asked for again', async () => {
    const audio = createBrowserAudio();
    audio.setVolume?.(0.4); // nothing in hand: nothing is made
    expect(Speaker.made).toHaveLength(0);
    await audio.play('https://example.test/loud');
    audio.setVolume?.(0.4);
    const [stream] = Speaker.made as [Speaker];
    expect(stream.volume).toBe(0.4);
    expect(stream.asked).toEqual([1]);
  });
});
