// The TV's speaker for a station whose stream the page may read (#334). On one TV a stream stopped arriving every
// minute or so and never came back by itself, and a second player that took over was up to half a second off: that
// was heard. Here there is one player for good. The page reads the stream and hands it over; when the line goes
// quiet it opens another and joins it to the first at the very byte (`splice.ts`), so there is nothing to hear.
//
// It also keeps all that a station sends ahead, 8 seconds and more for most, where a player by itself keeps 2 or 3.
import type { AudioEvent } from '../api';
import { TRAIL_LENGTH, type TvAudio } from './audio';
import { Head, Tail } from './splice';

/** The sound starts with this much in hand, in seconds. Most stations send more than that at once. */
export const START_S = 4;
/** Nothing new for this long: another line is opened. Few healthy ones are quiet for as long. */
export const QUIET_MS = 1000;
/** With more than this in hand, in seconds, there is time to wait longer. */
export const AMPLE_S = 10;
export const AMPLE_QUIET_MS = 3000;
/**
 * With this much, longer still. WYEP sends its sound in lumps a little over 3 seconds apart, and at 3 seconds it was
 * asked for a spare line at each of them: some 30 in 4 minutes, none of them needed (#334). A station that got us this
 * far ahead sends a new line as much, so it still reaches back to where the old one ended.
 */
export const DEEP_S = 20;
export const DEEP_QUIET_MS = 8000;
/** With less than this in hand, in seconds, there is no time to be sure. */
export const LOW_S = 3;
export const LOW_QUIET_MS = 600;
/** A new line that has not been joined after this long gets one more beside it. */
export const NEXT_MS = 4000;
/** So many at once, the old one included. */
export const MOST_LINES = 3;
/** With less than this left to play, in seconds, a line that cannot be joined at the byte is joined all the same. */
export const HOP_S = 0.5;
/** Without a sound for this long, it is given up, and the store's own tries begin. */
export const GIVE_UP_MS = 12_000;
/** How much of what was heard is kept, in seconds. */
export const KEEP_S = 30;
/** How often all of this is looked at. */
export const LOOK_MS = 100;

/** How long a line may bring nothing, with this many seconds in hand. */
function patienceFor(left: number): number {
  if (left < LOW_S) return LOW_QUIET_MS;
  if (left > DEEP_S) return DEEP_QUIET_MS;
  return left > AMPLE_S ? AMPLE_QUIET_MS : QUIET_MS;
}

/** `play` ends with false when this station's stream cannot be read by a page: another speaker has to do it. */
export interface StreamAudio extends Omit<TvAudio, 'play'> {
  play(url: string): Promise<boolean>;
}

interface Line {
  id: number;
  asked: number;
  stop: AbortController;
  head: Head;
  /** When it last brought something. */
  came: number;
}

/** What the player takes this stream for, or null when it takes no such thing. */
function kindOf(answer: Response): string | null {
  const said = answer.headers.get('Content-Type') ?? '';
  const kind = /aac/i.test(said) ? 'audio/aac' : /mpeg|mp3/i.test(said) ? 'audio/mpeg' : null;
  return kind && MediaSource.isTypeSupported(kind) ? kind : null;
}

/** What StreamTheWorld sends before it cuts a stream that was not asked for from its first byte. */
export const CUT_BYTES = 32_768;
const isWorld = (url: string): boolean =>
  /\.streamtheworld\.com$/.test(new URL(url, window.location.href).hostname);

/**
 * Asks a station for its stream. StreamTheWorld ends it after 32 kB, about 2 seconds, for most browsers' names, newer
 * TVs' among them, unless it is asked for from its first byte (#495). Only it is asked so: before Chrome 99 the header
 * makes the browser ask leave first (a preflight), which it and many stations refuse. Refused, it is asked without,
 * which the oldest TVs' names get all of.
 */
async function ask(url: string, signal: AbortSignal): Promise<Response> {
  const how: RequestInit = { signal, cache: 'no-store' };
  if (isWorld(url)) {
    try {
      return await fetch(url, { ...how, headers: { Range: 'bytes=0-' } });
    } catch (e) {
      if (signal.aborted) throw e;
    }
  }
  return fetch(url, how);
}

export const canReadStreams = (): boolean =>
  typeof MediaSource !== 'undefined' && typeof ReadableStream !== 'undefined';

export function createStreamAudio(): StreamAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const emit = (event: AudioEvent) => {
    for (const l of [...listeners]) l(event);
  };

  const trail: string[] = [];
  let made = 0;
  /** Ends whatever plays now. */
  let end: ((why: 'stop' | 'refused') => void) | null = null;
  let hush: (() => void) | null = null;
  let lateNow: () => number | null = () => null;

  function start(url: string): Promise<boolean> {
    const el = new Audio();
    const media = new MediaSource();
    const address = URL.createObjectURL(media);
    const queue: Uint8Array<ArrayBuffer>[] = [];
    const tail = new Tail();
    let buffer: SourceBuffer | null = null;
    let lines: Line[] = [];
    /** The line that is played. */
    let main: Line | null = null;
    let over = false;
    /** Paused, by whoever. No line is opened until it plays again. */
    let held = false;
    let heard = false;
    let asked = false;
    /** There is no sound, and there should be: since when. */
    let dry = 0;
    /** When something new came last, and when a line was opened last. */
    let came = 0;
    let opened = 0;
    /** How many bytes the player was handed. */
    let taken = 0;
    const world = isWorld(url);
    /** Up to when the player has the sound. As `came`, which a pause from the TV starts afresh. */
    let has = 0;
    /** For `late`: when the sound was asked for, less what was never heard. */
    const from = { asked: performance.now() };
    let settle: (can: boolean) => void = () => {};
    let refuse: (why: unknown) => void = () => {};
    const outcome = new Promise<boolean>((yes, no) => {
      settle = yes;
      refuse = no;
    });

    const inHand = () => {
      const { buffered } = el;
      return buffered.length ? buffered.end(buffered.length - 1) - el.currentTime : 0;
    };
    const note = (line: Line | null, what: string) => {
      const time = new Date().toISOString().slice(11, 23);
      trail.push(
        `${time} ${line?.id ?? '-'} line ${what} @${el.currentTime.toFixed(1)} +${inHand().toFixed(1)}`,
      );
      if (trail.length > TRAIL_LENGTH) trail.shift();
    };

    function finish(): void {
      over = true;
      clearInterval(timer);
      for (const line of lines) line.stop.abort();
      lines = [];
      main = null;
      el.pause();
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(address);
      if (end === finishAs) {
        end = hush = null;
        lateNow = () => null;
      }
    }
    function finishAs(why: 'stop' | 'refused'): void {
      if (over) return;
      finish();
      if (why === 'refused') settle(false);
      else refuse(new DOMException('Another call took its place', 'AbortError'));
    }
    function fail(what: string): void {
      if (over) return;
      note(main, what);
      if (!heard) {
        finishAs('refused');
        return;
      }
      finish();
      emit('error');
    }

    function feed(): void {
      if (over || !buffer || buffer.updating) return;
      try {
        const next = queue.shift();
        if (next) buffer.appendBuffer(next);
        else if (el.currentTime > KEEP_S * 2 && buffer.buffered.length) {
          if (buffer.buffered.start(0) < el.currentTime - KEEP_S * 2) {
            buffer.remove(0, el.currentTime - KEEP_S);
          }
        }
      } catch (e) {
        fail(`player refuses: ${e instanceof Error ? e.name : e}`);
      }
    }
    function take(bytes: Uint8Array<ArrayBuffer>): void {
      if (!bytes.length) return;
      came = has = performance.now();
      taken += bytes.length;
      tail.add(bytes);
      queue.push(bytes);
      feed();
    }

    function drop(line: Line): void {
      lines = lines.filter((l) => l !== line);
      if (main === line) main = null;
      line.stop.abort();
    }
    /** This line is the one that is played from here on, with `bytes` of it. */
    function follow(line: Line, bytes: Uint8Array<ArrayBuffer>): void {
      for (const other of lines) if (other !== line) drop(other);
      main = line;
      line.head = new Head();
      take(bytes);
      came = has = performance.now(); // joined counts as news, also when there is nothing after the join yet
    }

    async function read(line: Line): Promise<void> {
      try {
        const answer = await ask(url, line.stop.signal);
        if (!answer.ok || !answer.body) throw new Error(String(answer.status));
        if (over || !lines.includes(line)) return;
        if (!buffer) {
          const kind = kindOf(answer);
          if (!kind) {
            fail('no such sound');
            return;
          }
          buffer = media.addSourceBuffer(kind);
          // One frame after the other, whatever they say of themselves.
          buffer.mode = 'sequence';
          buffer.addEventListener('updateend', feed);
        }
        const reader = answer.body.getReader();
        let brought = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (over || !lines.includes(line)) return;
          if (done) {
            // Cut all the same: a TV on Chrome 95 to 98 may not send the header. An ordinary player sends it unasked.
            if (!heard && world && brought <= CUT_BYTES) {
              note(line, 'cut short');
              finishAs('refused');
              return;
            }
            throw new Error('ended');
          }
          brought += value.length;
          if (line === main) take(value);
          else if (!tail.bytes.length) follow(line, value);
          else {
            line.head.add(value);
            line.came = performance.now();
            const rest = line.head.after(tail);
            if (rest) {
              note(line, `joined after ${((performance.now() - line.asked) / 1000).toFixed(1)} s`);
              follow(line, rest);
            }
          }
        }
      } catch (e) {
        if (over || !lines.includes(line)) return;
        note(line, `lost: ${e instanceof Error ? e.message : e}`);
        drop(line);
        // Nothing ever came. Some stations let a page read them from some of their servers only: once more.
        if (!came && made - first >= 2 && !lines.length) finishAs('refused');
      }
    }
    const first = made;
    function open(): void {
      const line: Line = {
        id: ++made,
        asked: performance.now(),
        stop: new AbortController(),
        head: new Head(),
        came: 0,
      };
      opened = line.asked;
      lines.push(line);
      void read(line);
    }

    /**
     * The sound is nearly out and no line fits: go on with the newest that has any, about where the old one ended.
     * Both bring what is on the air now, so what is missing is what the new one brought since the old one's last.
     */
    function hop(): boolean {
      for (const line of [...lines].reverse()) {
        const missing = (line.came - came) / 1000;
        if (line === main || missing <= 0 || !buffer || buffer.updating || queue.length) continue;
        const next = line.head.latest(missing);
        if (!next) continue;
        note(line, 'joined with a hop');
        // Half a frame of the old line may be waiting for its other half.
        buffer.abort();
        // What it does not have is never heard, so the sound is that much less behind.
        from.asked += Math.max(0, line.came - has - next.seconds * 1000);
        follow(line, next.bytes);
        return true;
      }
      return false;
    }

    function look(): void {
      if (over || held || !opened) return;
      const now = performance.now();
      if (!heard && now - from.asked > GIVE_UP_MS) {
        note(main, 'never sounded');
        finishAs('refused');
        return;
      }
      const left = inHand();
      // A cut stream holds more than START_S at 64k and below, and its end may come a moment after its sound:
      // it must not have started by then, or it could not be left to the other players.
      if (!asked && left >= START_S && !(world && taken <= CUT_BYTES)) begin();
      if (dry && now - dry > GIVE_UP_MS) {
        fail('given up');
        return;
      }
      const quiet = now - came;
      // It came back by itself, and needs no other.
      if (main && lines.length > 1 && quiet < LOOK_MS * 2) {
        note(main, 'came back');
        for (const line of lines) if (line !== main) drop(line);
        return;
      }
      if (heard && left < HOP_S && quiet > LOW_QUIET_MS && lines.some((l) => l !== main)) {
        if (hop()) return;
      }
      const spares = lines.length - (main ? 1 : 0);
      const patience = patienceFor(left);
      // Also after one that was refused at once: not ten times a second.
      const since = main && !spares ? Math.max(came, opened) : opened;
      if (now - since < (spares ? NEXT_MS : patience)) return;
      if (!spares) note(main, 'quiet');
      if (lines.length >= MOST_LINES) {
        const oldest = lines.find((l) => l !== main);
        if (oldest) drop(oldest);
      }
      open();
    }

    function begin(): void {
      asked = true;
      el.play().then(
        () => settle(true),
        (e: unknown) => {
          const name = e instanceof DOMException ? e.name : '';
          if (name === 'NotAllowedError') {
            finish();
            refuse(e);
          } else if (!over) fail(`would not play: ${name || e}`);
        },
      );
    }

    function on(type: string, does: () => void): void {
      el.addEventListener(type, () => {
        // Taking its stream away is an error to it, and no news.
        if (!over) does();
      });
    }
    on('playing', () => {
      if (el.paused) return;
      held = false;
      heard = true;
      dry = 0;
      note(main, 'playing');
      emit('playing');
    });
    on('waiting', () => {
      if (!heard || held) return;
      dry ||= performance.now();
      note(main, 'waiting');
      emit('waiting');
    });
    on('pause', () => {
      if (!el.paused) return;
      if (!held) hold();
      emit('paused');
    });
    // Played again from the TV's side: what the line sent in between is gone, so it starts where it can.
    on('play', () => {
      if (!held) return;
      held = false;
      dry ||= performance.now();
      came = opened = performance.now();
      open();
    });
    on('error', () => fail(`error ${el.error?.code ?? ''}`));

    function hold(): void {
      held = true;
      dry = 0;
      for (const line of lines) drop(line);
    }

    const timer = setInterval(look, LOOK_MS);
    end = finishAs;
    hush = () => {
      if (!heard) finishAs('stop');
      else {
        hold();
        el.pause();
      }
    };
    lateNow = () => {
      const played = el.currentTime;
      return played ? Math.max(0, (performance.now() - from.asked) / 1000 - played) : null;
    };
    media.addEventListener('sourceopen', open, { once: true });
    el.src = address;
    return outcome;
  }

  return {
    play(url) {
      end?.('stop');
      return start(url);
    },
    bridge() {},
    pause: () => hush?.(),
    stop: () => end?.('stop'),
    late: () => lateNow(),
    trail: () => [...trail],
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
