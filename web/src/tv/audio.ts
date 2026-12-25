// The TV's speaker (#334). The same small interface as the phone's (`../api/audio.ts`), with one thing
// more: a spare. On the first TV it was tried on, a station's stream ran dry every few minutes, with
// about four seconds between the line going quiet (`stalled`) and the sound ending. So at the first
// sign of trouble a second stream of the same station is started without a sound, and takes over when
// the first runs dry. The store's own tries, with their growing waits, come after that.
import type { AudioEvent, PhoneAudio } from '../api';

/** No sound this long after asking, and a second try is started beside the first. */
export const SLOW_MS = 10_000;
/** A spare nobody has needed for this long is let go. */
export const SPARE_MS = 15_000;
/** And then a line that only goes quiet, and never dry, gets no other for this long. */
export const REST_MS = 60_000;

interface Voice {
  el: HTMLAudioElement;
  asked: number;
  /** It plays now. */
  sounds: boolean;
}

export function createTvAudio(): PhoneAudio {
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
    const was = main;
    main = spare;
    spare = null;
    main.el.muted = false;
    heard = true;
    dry = dead = false;
    close(was);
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
      if (dry) {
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
      case 'stalled':
        if (heard && performance.now() >= restUntil) help();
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
      if (dry) swap();
    } else if (type === 'waiting') voice.sounds = false;
    else if (type === 'error' || type === 'ended') {
      dropSpare();
      if (dead) lose('error');
    }
  }

  function open(muted: boolean): Voice {
    const el = new Audio();
    const voice: Voice = { el, asked: performance.now(), sounds: false };
    el.preload = 'none';
    el.muted = muted;
    for (const type of ['playing', 'waiting', 'stalled', 'pause', 'error', 'ended']) {
      el.addEventListener(type, () => {
        // One that was let go still has things to say: taking its stream away is an error to it.
        if (!el.getAttribute('src')) return;
        if (voice === main) onMain(type);
        else if (voice === spare) onSpare(voice, type);
      });
    }
    el.src = url;
    return voice;
  }

  function closeAll(): void {
    clearTimeout(slowTimer);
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
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
