// "This phone": the speaker of the device the page is open on. The store talks to this small
// interface, so the real page uses an audio element and the sample sets use a silent stand-in.

export type AudioEvent = 'playing' | 'waiting' | 'error' | 'paused' | 'ended';

export interface PhoneAudio {
  /** Start a stream. Rejects when the browser refuses (an `AbortError` means another call replaced it). */
  play(url: string): Promise<void>;
  /** Fall silent but keep the stream in hand, so the lock screen keeps its player. */
  pause(): void;
  /** Stop and let go of the stream. */
  stop(): void;
  /** Listen to what the speaker does. Returns the way to stop listening. */
  subscribe(listener: (event: AudioEvent) => void): () => void;
}

/** The real speaker: one audio element that is made on first use and lives as long as the page. */
export function createBrowserAudio(): PhoneAudio {
  let element: HTMLAudioElement | null = null;
  const listeners = new Set<(event: AudioEvent) => void>();
  const emit = (event: AudioEvent) => {
    for (const l of listeners) l(event);
  };
  const get = (): HTMLAudioElement => {
    if (element) return element;
    const audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('playing', () => emit('playing'));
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
    play(url) {
      const audio = get();
      audio.src = url;
      audio.load();
      return audio.play();
    },
    pause() {
      element?.pause();
    },
    stop() {
      if (!element) return;
      element.pause();
      element.removeAttribute('src');
      element.load();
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
  /** Make the pretend speaker raise an event, like a stream that drops. */
  emit(event: AudioEvent): void;
}

/**
 * A silent speaker for the sample sets and for tests. By default a stream "plays" at once; pass
 * `{ start: 'hold' }` to leave it loading, or `{ start: 'fail' }` to make it refuse.
 */
export function createSampleAudio(options: { start?: 'play' | 'hold' | 'fail' } = {}): SampleAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const log: string[] = [];
  const emit = (event: AudioEvent) => {
    for (const l of listeners) l(event);
  };
  return {
    log,
    emit,
    async play(url) {
      log.push(`play ${url}`);
      if (options.start === 'fail') throw new DOMException('not allowed', 'NotAllowedError');
      if (options.start !== 'hold') queueMicrotask(() => emit('playing'));
    },
    pause() {
      log.push('pause');
    },
    stop() {
      log.push('stop');
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
