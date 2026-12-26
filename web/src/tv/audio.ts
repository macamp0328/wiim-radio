// The TV's speaker for a station whose stream a page may not read (#334); for all others it is `stream.ts`, and
// `speaker.ts` chooses. The same small interface as the phone's (`../api/audio.ts`), with one thing
// more: a spare. On the first TV it was tried on, a station's stream ran dry every few minutes. At the
// first sign of trouble a second stream of the same station is started without a sound. When the first
// stays quiet, the second takes over while there is still something to hear, so that there is no gap; at
// the latest it does when the first runs dry.
//
// There are two signs. The sure one is how much is ready to play: Chrome holds a steady 2.3 seconds of a
// healthy stream, and that drains evenly once the line is gone. The other is the browser's own `stalled`,
// which that TV said about four seconds before the end, and Chrome on a Mac did not say at all. The store's own tries, with their growing waits, come after that.
import type { AudioEvent, PhoneAudio } from '../api';

/** No sound this long after asking, and a second try is started beside the first. */
export const SLOW_MS = 10_000;
/** A spare nobody has needed for this long is let go. */
export const SPARE_MS = 15_000;
/** And then a line that only goes quiet, and never dry, gets no other for this long. */
export const REST_MS = 60_000;
/** A line that is quiet for this long after `stalled` is gone. The sound ends about four seconds after it. */
export const GONE_MS = 2000;
/** How often what is ready to play is looked at. */
export const LOOK_MS = 100;
/** Nothing new for this long, while what is ready plays on: the line may be gone. */
export const QUIET_MS = 500;
/**
 * With no more than this left to play, in seconds, the spare takes over. Long enough for the fade, and
 * short enough for KXLU, which has one second ready and brings its sound in lumps of half a second.
 */
export const LAST_S = 0.4;
/** Changing over in good time, the old one is heard for this long under the new one. */
export const FADE_MS = 300;
/** How much of what happened is kept, for whoever asks. */
export const TRAIL_LENGTH = 120;

export interface TvAudio extends PhoneAudio {
  /** What the streams did lately, oldest first: when, which, what, and how much was ready to play. */
  trail(): string[];
}

interface Voice {
  id: number;
  el: HTMLAudioElement;
  asked: number;
  /** It plays now. */
  sounds: boolean;
  /** Where what it has ready ends, in seconds, and since when that is so, in ms. */
  end: number;
  since: number;
  /** It had its spare for this quiet spell. One that is refused is not asked for ten times a second. */
  helped: boolean;
}

/** Where what is ready to play ends, on the stream's own clock. */
function endOf({ buffered }: HTMLAudioElement): number | null {
  return buffered?.length ? buffered.end(buffered.length - 1) : null;
}

export function createTvAudio(): TvAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const emit = (event: AudioEvent) => {
    for (const l of [...listeners]) l(event);
  };

  let url = '';
  let main: Voice | null = null;
  let spare: Voice | null = null;
  /** The main one has made a sound since `play`. */
  let heard = false;
  /** There is no sound now, and there should be. */
  let dry = false;
  /** The main one is over: only the spare can bring the sound back. */
  let dead = false;
  /** Paused or given up. Whatever the line does then, no spare may bring the sound back: nobody asked for it. */
  let held = false;
  let restUntil = 0;
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  let spareTimer: ReturnType<typeof setTimeout> | undefined;
  let goneTimer: ReturnType<typeof setTimeout> | undefined;
  /** The main one's line has stopped, though it may still sound. */
  let gone = false;
  /** The one that is fading out. */
  let fading: { voice: Voice; timer: ReturnType<typeof setInterval> } | null = null;

  let lookTimer: ReturnType<typeof setInterval> | undefined;

  let made = 0;
  const trail: string[] = [];
  function note(voice: Voice, what: string): void {
    const { el, id } = voice;
    const end = endOf(el);
    const ready = end === null ? '' : ` +${(end - el.currentTime).toFixed(1)}`;
    const role = voice === main ? 'main' : voice === spare ? 'spare' : 'old';
    trail.push(
      `${new Date().toISOString().slice(11, 23)} ${id} ${role} ${what} @${el.currentTime.toFixed(1)}${ready}`,
    );
    if (trail.length > TRAIL_LENGTH) trail.shift();
  }

  function endFade(): void {
    if (!fading) return;
    const { voice, timer } = fading;
    clearInterval(timer);
    fading = null;
    close(voice);
  }

  function fade(voice: Voice): void {
    endFade();
    const steps = 6;
    let left = steps;
    const timer = setInterval(() => {
      left--;
      voice.el.volume = left / steps;
      if (!left) endFade();
    }, FADE_MS / steps);
    fading = { voice, timer };
  }

  /** The main one's line moves again, or another one is the main one. */
  function alive(): void {
    clearTimeout(goneTimer);
    goneTimer = undefined;
    gone = false;
  }

  function doubt(): void {
    if (goneTimer !== undefined) return;
    goneTimer = setTimeout(() => {
      gone = true;
      if (spare?.sounds) swap();
      else help();
    }, GONE_MS);
  }

  function close(voice: Voice | null): void {
    if (!voice) return;
    voice.el.pause();
    voice.el.removeAttribute('src');
    voice.el.load();
  }

  function dropSpare(): void {
    clearTimeout(spareTimer);
    const was = spare;
    spare = null; // first: what it still says is no news
    close(was);
  }

  /** The spare is the one that is heard from here on. */
  function swap(): void {
    if (!spare) return;
    clearTimeout(spareTimer);
    clearTimeout(slowTimer);
    alive();
    const was = main;
    const early = !dry && !dead;
    main = spare;
    spare = null;
    main.el.muted = false;
    heard = true;
    dry = dead = false;
    note(main, early ? 'takes over in time' : 'takes over late');
    if (was && early) fade(was);
    else close(was);
    emit('playing');
  }

  /** No spare is of use any more, and the main one is over. */
  function lose(event: AudioEvent): void {
    dry = true;
    emit(event);
  }

  function watchSpare(): void {
    clearTimeout(spareTimer);
    spareTimer = setTimeout(() => {
      if (dry || goneTimer !== undefined) {
        watchSpare();
        return;
      }
      restUntil = performance.now() + REST_MS;
      dropSpare();
    }, SPARE_MS);
  }

  function help(): void {
    if (spare || !url || held) return;
    const voice = open(true);
    spare = voice;
    watchSpare();
    // Why it would not is said by its `error`.
    voice.el.play().catch(() => {});
  }

  /** Is the main one running out? */
  function look(): void {
    if (!main || held || dry || !heard) return;
    const end = endOf(main.el);
    if (end === null) return;
    const now = performance.now();
    const left = end - main.el.currentTime;
    if (end !== main.end) {
      main.end = end;
      main.since = now;
      main.helped = false;
      return;
    }
    if (now - main.since < QUIET_MS) return;
    if (spare?.sounds) {
      if (left <= LAST_S) swap();
    } else if (!spare && !main.helped && (now >= restUntil || left <= LAST_S)) {
      main.helped = true;
      note(main, 'drains');
      help();
    }
  }

  function onMain(type: string): void {
    const { el } = main as Voice;
    if (held && type !== 'playing' && type !== 'pause') return;
    switch (type) {
      case 'playing':
        // It was said before the pause, and is heard after it.
        if (el.paused) return;
        held = false;
        clearTimeout(slowTimer);
        // The first try came through after all. Later on, one that ran dry is not trusted at once.
        if (!heard) dropSpare();
        heard = true;
        dry = false;
        emit('playing');
        return;
      case 'progress':
        alive();
        return;
      case 'stalled':
        if (!heard) return;
        doubt();
        if (performance.now() >= restUntil) help();
        return;
      case 'waiting':
        dry = true;
        if (spare?.sounds) {
          swap();
          return;
        }
        if (heard) help();
        emit('waiting');
        return;
      case 'pause':
        // A stream that drops raises `pause` just before `ended`: that is the line, not a pause.
        if (!el.paused || el.ended) return;
        held = true;
        clearTimeout(slowTimer);
        alive();
        dropSpare();
        emit('paused');
        return;
      default:
        // `error`, or `ended`: a live stream has no end of its own
        dead = dry = true;
        if (spare?.sounds) {
          swap();
          return;
        }
        help();
        emit('waiting');
    }
  }

  function onSpare(voice: Voice, type: string): void {
    if (type === 'playing') {
      voice.sounds = true;
      if (dry || gone) swap();
    } else if (type === 'waiting') voice.sounds = false;
    else if (type === 'error' || type === 'ended') {
      dropSpare();
      if (dead) lose('error');
    }
  }

  function open(muted: boolean): Voice {
    const el = new Audio();
    const voice: Voice = {
      id: ++made,
      el,
      asked: performance.now(),
      sounds: false,
      end: 0,
      since: 0,
      helped: false,
    };
    el.preload = 'none';
    el.muted = muted;
    for (const type of ['playing', 'waiting', 'stalled', 'progress', 'pause', 'error', 'ended']) {
      el.addEventListener(type, () => {
        // One that was let go still has things to say: taking its stream away is an error to it.
        if (!el.getAttribute('src')) return;
        // It comes three times a second: only the one that ends a doubt is worth a line.
        if (type !== 'progress' || (voice === main && goneTimer !== undefined)) note(voice, type);
        if (voice === main) onMain(type);
        else if (voice === spare) onSpare(voice, type);
      });
    }
    el.src = url;
    return voice;
  }

  function closeAll(): void {
    clearInterval(lookTimer);
    clearTimeout(slowTimer);
    alive();
    endFade();
    dropSpare();
    const was = main;
    main = null;
    close(was);
  }

  return {
    async play(next) {
      closeAll();
      url = next;
      heard = dead = held = false;
      dry = true;
      restUntil = 0;
      const voice = open(false);
      main = voice;
      slowTimer = setTimeout(help, SLOW_MS);
      lookTimer = setInterval(look, LOOK_MS);
      try {
        await voice.el.play();
      } catch (e) {
        const name = e instanceof DOMException ? e.name : '';
        // Any other reason is a stream that would not start, which `error` says, and the spare tries.
        if (name === 'NotAllowedError' || name === 'AbortError') throw e;
      }
    },
    // A TV has no lock screen to keep a player on.
    bridge() {},
    pause() {
      held = true;
      clearTimeout(slowTimer);
      alive();
      endFade();
      dropSpare();
      main?.el.pause();
    },
    stop() {
      closeAll();
      url = '';
    },
    late() {
      const played = main?.el.currentTime;
      return main && played ? Math.max(0, (performance.now() - main.asked) / 1000 - played) : null;
    },
    trail: () => [...trail],
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
