// Switching straight from one station to another on This phone. Setting a new `src` on a playing
// audio element can make the browser raise `pause` for the old stream after the new one is set;
// that must not read as "someone paused", or the new station is stopped as it starts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { BASE_NOW } from './fixtures/sets';
import { createSampleStore } from './sampleStore';
import type { Store } from './store';

const made: Store[] = [];
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
});

function hosted() {
  const audio = createSampleAudio({ start: 'hold' });
  const s = createSampleStore({ set: 'hosted', clock: () => BASE_NOW, audio });
  made.push(s.store);
  return { ...s, view: () => s.store.getSnapshot() };
}

describe('switching station on This phone', () => {
  it('keeps the new station when a pause for the old stream arrives first', async () => {
    const { audio, view } = hosted();
    await view().actions.play(5);
    audio.emit('playing');
    expect(view().phone).toEqual({ slot: 5, status: 'playing' });

    await view().actions.play(6);
    audio.emit('paused'); // the old stream letting go, before the new one plays
    expect(view().phone).toEqual({ slot: 6, status: 'loading' });
    audio.emit('playing');
    expect(view().phone).toEqual({ slot: 6, status: 'playing' });
  });

  it('also ignores a pause that arrives after the new stream starts buffering', async () => {
    const { audio, view } = hosted();
    await view().actions.play(5);
    audio.emit('playing');
    await view().actions.play(6);
    audio.emit('waiting');
    audio.emit('paused');
    expect(view().phone).toEqual({ slot: 6, status: 'loading' });
    audio.emit('playing');
    expect(view().phone.status).toBe('playing');
  });

  it('still stops when a real pause comes after the new stream plays', async () => {
    const { audio, view } = hosted();
    await view().actions.play(5);
    audio.emit('playing');
    await view().actions.play(6);
    audio.emit('paused');
    audio.emit('playing');
    audio.emit('paused');
    expect(view().phone).toEqual({ slot: null, status: 'stopped' });
  });

  it('a stream that fails to start after a swap still shows as failed', async () => {
    const { audio, view } = hosted();
    await view().actions.play(5);
    audio.emit('playing');
    await view().actions.play(6);
    audio.emit('error');
    expect(view().phone).toEqual({ slot: 6, status: 'error' });
    audio.emit('paused'); // nothing to stop: the failure stands
    expect(view().phone.status).toBe('error');
  });

  it('Stop while the swap is loading stops, and a later pause is harmless', async () => {
    const { audio, view } = hosted();
    await view().actions.play(5);
    audio.emit('playing');
    await view().actions.play(6);
    await view().actions.stop();
    expect(view().phone).toEqual({ slot: null, status: 'stopped' });
    audio.emit('paused');
    expect(view().phone.slot).toBeNull();
    vi.useRealTimers();
  });
});
