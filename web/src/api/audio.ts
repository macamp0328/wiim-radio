// "This phone": the speaker of the device the page is open on. The store talks to this small
// interface, so the real page uses an audio element and the sample sets use a silent stand-in.

export type AudioEvent = 'playing' | 'waiting' | 'error' | 'paused' | 'ended';

export interface PhoneAudio {
  /**
   * Start a stream, at `volume` (0 to 1, default 1) from its first sound: how a loud station is
   * turned down (`loudness.ts`). Rejects when the browser refuses (an `AbortError` means another
   * call replaced it).
   */
  play(url: string, volume?: number): Promise<void>;
  /**
   * Change the volume of the stream in hand, without asking for it again. The TV's speaker has no
   * such thing.
   */
  setVolume?(volume: number): void;
  /**
   * Play silence while a dropped stream is got back. Starting a stream again empties the browser's
   * player for a moment; with nothing playing Chrome takes the player off the lock screen, Android
   * then cuts a locked browser off the network, and no later try can reach the station. The stream
   * `playing`, `pause()` and `stop()` all end the silence.
   */
  bridge(): void;
  /** Fall silent but keep the stream in hand, so the lock screen keeps its player. */
  pause(): void;
  /** Stop and let go of the stream. */
  stop(): void;
  /**
   * Seconds lost since the stream was asked for: the time gone by, less the sound played. It takes
   * in the start and every stall. Null before the first sound. (A browser cannot say how far behind
   * live it is: Chrome's `buffered` is 2.3 seconds on every station, whatever the server sent.)
   */
  late(): number | null;
  /** Listen to what the speaker does. Returns the way to stop listening. */
  subscribe(listener: (event: AudioEvent) => void): () => void;
}

/**
 * Silence as a WAV file: 8 bit mono, where every sample at 128 is no sound. Ten seconds, because a
 * browser gives a player a place on the lock screen only when it is longer than five.
 */
export function silence(seconds = 10, rate = 8000): Blob {
  const samples = seconds * rate;
  const bytes = new Uint8Array(44 + samples).fill(128, 44);
  const view = new DataView(bytes.buffer);
  const name = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);
  name(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  name(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // the length of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true); // bytes a second
  view.setUint16(32, 1, true); // bytes a sample
  view.setUint16(34, 8, true); // bits a sample
  name(36, 'data');
  view.setUint32(40, samples, true);
  return new Blob([bytes], { type: 'audio/wav' });
}

/**
 * The real speaker: one audio element for the stream, made on first use and living as long as the
 * page, and a second one that only ever plays silence, for `bridge()`.
 */
export function createBrowserAudio(): PhoneAudio {
  let element: HTMLAudioElement | null = null;
  let quiet: HTMLAudioElement | null = null;
  let bridging = false;
  let asked = 0;
  const listeners = new Set<(event: AudioEvent) => void>();
  const emit = (event: AudioEvent) => {
    for (const l of listeners) l(event);
  };
  /** End the silence, if there is any. */
  const hush = () => {
    bridging = false;
    quiet?.pause();
  };
  const getQuiet = (): HTMLAudioElement => {
    if (quiet) return quiet;
    const q = new Audio(URL.createObjectURL(silence()));
    q.loop = true;
    q.addEventListener('pause', () => {
      // Not by us: a call or another app wants the sound while the stream is being got back.
      if (!bridging || !q.paused) return;
      bridging = false;
      element?.pause(); // a try already on its way must not start up over the call
      emit('paused');
    });
    // The browser hands the sound back after a call: silence nobody asked for is stopped again.
    q.addEventListener('playing', () => {
      if (!bridging) q.pause();
    });
    quiet = q;
    return q;
  };
  const get = (): HTMLAudioElement => {
    if (element) return element;
    const audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('playing', () => {
      hush();
      emit('playing');
    });
    audio.addEventListener('waiting', () => emit('waiting'));
    audio.addEventListener('error', () => {
      // Taking the stream away on purpose raises an error too: only a stream that was set counts.
      if (audio.getAttribute('src')) emit('error');
    });
    audio.addEventListener('pause', () => {
      // A stream that drops raises `pause` just before `ended`: that is the connection, not a pause.
      if (audio.getAttribute('src') && audio.paused && !audio.ended) emit('paused');
    });
    audio.addEventListener('ended', () => emit('ended'));
    element = audio;
    return audio;
  };
  return {
    play(url, volume = 1) {
      const audio = get();
      audio.src = url;
      // After the old stream is let go, so that it never jumps; before the new one is asked for.
      audio.volume = volume;
      audio.load();
      asked = performance.now();
      return audio.play();
    },
    setVolume(volume) {
      if (element) element.volume = volume;
    },
    bridge() {
      if (bridging) return;
      bridging = true;
      getQuiet()
        .play()
        .catch(() => {
          // A newer `bridge()` may have it playing by now.
          if (quiet?.paused) bridging = false;
        });
    },
    pause() {
      hush();
      element?.pause();
    },
    stop() {
      hush();
      if (!element) return;
      element.pause();
      element.removeAttribute('src');
      element.load();
    },
    late() {
      const played = element?.currentTime;
      return played ? Math.max(0, (performance.now() - asked) / 1000 - played) : null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface SampleAudio extends PhoneAudio {
  /** What was asked of the pretend speaker, as "play <url>" and "stop". */
  readonly log: string[];
  /** The volume asked for with each "play", and each change to it, in order. */
  readonly volumes: number[];
  /** Make the pretend speaker raise an event, like a stream that drops. */
  emit(event: AudioEvent): void;
  /** Say how many seconds it has lost. */
  setLate(seconds: number | null): void;
}

/**
 * A silent speaker for the sample sets and for tests. By default a stream "plays" at once; pass
 * `{ start: 'hold' }` to leave it loading, or `{ start: 'fail' }` to make it refuse.
 */
export function createSampleAudio(options: { start?: 'play' | 'hold' | 'fail' } = {}): SampleAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const log: string[] = [];
  const volumes: number[] = [];
  let lost: number | null = null;
  const emit = (event: AudioEvent) => {
    for (const l of listeners) l(event);
  };
  return {
    log,
    volumes,
    emit,
    async play(url, volume = 1) {
      log.push(`play ${url}`);
      volumes.push(volume);
      if (options.start === 'fail') throw new DOMException('not allowed', 'NotAllowedError');
      if (options.start !== 'hold') queueMicrotask(() => emit('playing'));
    },
    setVolume(volume) {
      volumes.push(volume);
    },
    bridge() {
      log.push('bridge');
    },
    pause() {
      log.push('pause');
    },
    stop() {
      log.push('stop');
    },
    late: () => lost,
    setLate(seconds) {
      lost = seconds;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
