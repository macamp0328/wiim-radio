// Evening the stations out (#247): which volume a station is played at, and when.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { createClient } from './client';
import { LAST_KEY } from './comeback';
import { BASE_NOW, sampleSet } from './fixtures/sets';
import { TARGET_LUFS, volumeFor } from './loudness';
import { createSampleServer } from './sample';
import { createSampleStore } from './sampleStore';
import { createStore, RETRY_MS, type Store } from './store';

// The pages that play on this device are the public site's, where the switch is off. Turning it on
// here is what it will be once Miles says so.
const flipped = vi.hoisted(() => ({ on: false }));
vi.mock('./evened', async (original) => {
  const real = await original<typeof import('./evened')>();
  return { evened: (publicSite: boolean) => flipped.on || real.evened(publicSite) };
});

const made: Store[] = [];
beforeEach(() => {
  flipped.on = true;
});
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.useRealTimers();
});

const loud = -9.9;
const middle = -15.6;
const quiet = -21.4;
const down = (loudness: number) => 10 ** ((TARGET_LUFS - loudness) / 20);

/** The public site, with a loud station on key 5, a middling one on 6, a quiet one on 7 and none on 8. */
function lineup() {
  const set = sampleSet('hosted');
  const figures: Record<number, number> = { 5: loud, 6: middle, 7: quiet };
  set.now.stations = set.now.stations.map((s) => {
    const loudness = figures[s.slot];
    return loudness === undefined ? s : { ...s, loudness };
  });
  return set;
}

function page() {
  const audio = createSampleAudio();
  const s = createSampleStore({ set: lineup(), clock: () => BASE_NOW, audio });
  made.push(s.store);
  return { audio, view: () => s.store.getSnapshot() };
}

describe('the volume a station is played at', () => {
  it('turns a louder station down to the target, by one step', () => {
    expect(volumeFor(loud, false)).toBeCloseTo(down(loud), 10);
    // 8.1 dB down is a little under two fifths of the full volume.
    expect(volumeFor(loud, false)).toBeCloseTo(0.3936, 3);
  });

  it('turns nothing up', () => {
    expect(volumeFor(quiet, false)).toBe(1);
    expect(volumeFor(TARGET_LUFS, false)).toBe(1);
  });

  it('plays a station with no figure as it is', () => {
    expect(volumeFor(undefined, false)).toBe(1);
  });

  it('leaves the public site as it is until the switch is turned', () => {
    flipped.on = false;
    expect(volumeFor(loud, true)).toBe(1);
    expect(volumeFor(loud, false)).toBeLessThan(1);
    flipped.on = true;
    expect(volumeFor(loud, true)).toBeLessThan(1);
  });
});

describe('the speaker on this device', () => {
  it('gets each station at its own volume, and full volume for one with no figure', async () => {
    const { audio, view } = page();
    for (const slot of [5, 6, 7, 8]) await view().actions.play(slot);
    expect(audio.volumes).toEqual([down(loud), down(middle), 1, 1]);
  });

  it('keeps the step after a stream drops and is got back', async () => {
    vi.useFakeTimers();
    const { audio, view } = page();
    await view().actions.play(5);
    await vi.advanceTimersByTimeAsync(0);
    audio.emit('error');
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0);
    expect(audio.volumes).toEqual([down(loud), down(loud)]);
  });

  it('keeps the step when play follows a pause', async () => {
    const { audio, view } = page();
    await view().actions.play(5);
    view().actions.pausePhone();
    await view().actions.resumePhone();
    expect(audio.volumes).toEqual([down(loud), down(loud)]);
  });

  it('has the step on from the first sound when the page comes back to a station', async () => {
    vi.useFakeTimers();
    const set = lineup();
    const name = set.now.stations.find((s) => s.slot === 5)?.name ?? '';
    const server = createSampleServer({ set, clock: () => BASE_NOW });
    const audio = createSampleAudio();
    const store = createStore({
      client: createClient({ fetch: server.fetch }),
      audio,
      storage: {
        getItem: (key) => (key === LAST_KEY ? JSON.stringify({ name, as: 'on' }) : null),
        setItem: () => {},
      },
      tabs: null,
      reloaded: false,
      poll: false,
      clock: () => BASE_NOW,
    });
    made.push(store);
    await store.getSnapshot().actions.refresh();
    await vi.advanceTimersByTimeAsync(1000);
    expect(audio.volumes).toEqual([down(loud)]);
  });

  it('plays every station as it is on the public site, as built', async () => {
    flipped.on = false;
    const { audio, view } = page();
    expect(view().publicSite).toBe(true);
    for (const slot of [5, 6, 7, 8]) await view().actions.play(slot);
    expect(audio.volumes).toEqual([1, 1, 1, 1]);
  });
});
