// The TV's speaker, as the store knows it (#334): `stream.ts` where a page may read the station's stream, and for the
// few that forbid it (WFMU, KALX) the two players of `audio.ts`: an ordinary player may play what a page may not read.
import type { AudioEvent } from '../api';
import { createTvAudio, TRAIL_LENGTH, type TvAudio } from './audio';
import { canReadStreams, createStreamAudio } from './stream';

export function createTvSpeaker(): TvAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const pair = createTvAudio();
  const stream = canReadStreams() ? createStreamAudio() : null;
  let now: Omit<TvAudio, 'play'> = stream ?? pair;
  let turn = 0;

  for (const one of [pair, stream]) {
    one?.subscribe((event) => {
      if (one === now) for (const l of [...listeners]) l(event);
    });
  }

  return {
    async play(url) {
      const mine = ++turn;
      if (stream) {
        now = stream;
        pair.stop();
        if (await stream.play(url)) return;
        if (mine !== turn) throw new DOMException('Another call took its place', 'AbortError');
      }
      now = pair;
      await pair.play(url);
    },
    bridge() {},
    pause() {
      turn++;
      now.pause();
    },
    stop() {
      turn++;
      now.stop();
    },
    late: () => now.late(),
    // Each line starts with its time.
    trail: () => [...pair.trail(), ...(stream?.trail() ?? [])].sort().slice(-TRAIL_LENGTH),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
