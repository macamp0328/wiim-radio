// Evening the stations out (#247): which volume a station is played at, and when.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { createClient } from './client';
import { LAST_KEY } from './comeback';
import { BASE_NOW, sampleSet } from './fixtures/sets';
import {
  askVolume,
  EVENED_BY_DEFAULT,
  EVENED_KEY,
  forgetEvened,
  isEvened,
  setEvened,
  TARGET_LUFS,
  VOLUME_READ_MS,
  volumeFor,
  volumeWorks,
} from './loudness';
import { createSampleServer } from './sample';
import { createSampleStore } from './sampleStore';
import { createStore, RETRY_MS, type Store } from './store';

const made: Store[] = [];
beforeEach(() => {
  window.localStorage.clear();
  forgetEvened();
});
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  forgetEvened();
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

describe('the switch', () => {
  it('is on for a device that has nothing kept', () => {
    expect(EVENED_BY_DEFAULT).toBe(true);
    expect(isEvened()).toBe(true);
    expect(window.localStorage.getItem(EVENED_KEY)).toBeNull(); // looking keeps nothing
    expect(volumeFor(loud)).toBeCloseTo(down(loud), 10);
  });

  it.each([
    ['off', false],
    ['on', true],
  ])('stays %s on a device that has that kept', (kept, evened) => {
    window.localStorage.setItem(EVENED_KEY, kept);
    forgetEvened(); // as a new page finds it
    expect(isEvened()).toBe(evened);
    expect(volumeFor(loud) < 1).toBe(evened);
  });

  it('is kept on the device, so a reload finds it as it was left', () => {
    setEvened(false);
    forgetEvened();
    expect(window.localStorage.getItem(EVENED_KEY)).toBe('off');
    expect(isEvened()).toBe(false);
    setEvened(true);
    forgetEvened();
    expect(window.localStorage.getItem(EVENED_KEY)).toBe('on');
    expect(isEvened()).toBe(true);
  });

  it('holds until the page closes where the device keeps nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    expect(isEvened()).toBe(true);
    setEvened(false);
    expect(isEvened()).toBe(false);
  });
});

describe('the volume a station is played at', () => {
  it('is full for every station while the switch is off', () => {
    setEvened(false);
    expect([loud, middle, quiet, undefined].map(volumeFor)).toEqual([1, 1, 1, 1]);
  });

  it('turns a louder station down to the target, by one step', () => {
    expect(volumeFor(loud)).toBeCloseTo(down(loud), 10);
    // 8.1 dB down is a little under two fifths of the full volume.
    expect(volumeFor(loud)).toBeCloseTo(0.3936, 3);
  });

  it('turns nothing up, and leaves a station with no figure as it is', () => {
    expect([quiet, TARGET_LUFS, undefined].map(volumeFor)).toEqual([1, 1, 1]);
  });
});

/** As an iPhone's: a volume that is set reads back at first, and a moment later is full again. */
class Deaf {
  private set = 1;
  get volume() {
    return this.set;
  }
  set volume(next: number) {
    this.set = next;
    setTimeout(() => {
      this.set = 1;
    }, 7);
  }
}

describe('whether a browser keeps a page’s volume', () => {
  const answer = async () => {
    vi.useFakeTimers();
    askVolume();
    expect(volumeWorks()).toBe(false); // not known yet
    await vi.advanceTimersByTimeAsync(VOLUME_READ_MS);
    return volumeWorks();
  };

  it('is yes where what was set is still there a moment later', async () => {
    expect(await answer()).toBe(true);
  });

  it('is no where it reads back at once and is full again later, as on an iPhone', async () => {
    vi.stubGlobal('Audio', Deaf);
    expect(await answer()).toBe(false);
  });
});

describe('the speaker on this device', () => {
  it('plays every station as it is where off is kept', async () => {
    window.localStorage.setItem(EVENED_KEY, 'off');
    const { audio, view } = page();
    for (const slot of [5, 6, 7, 8]) await view().actions.play(slot);
    expect(audio.volumes).toEqual([1, 1, 1, 1]);
  });

  it('gets each station at its own volume where nothing is kept', async () => {
    const { audio, view } = page();
    for (const slot of [5, 6, 7, 8, 5]) await view().actions.play(slot);
    expect(audio.volumes).toEqual([down(loud), down(middle), 1, 1, down(loud)]);
  });

  it('is turned up and down again while a station plays, without asking for the stream again', async () => {
    const { audio, view } = page();
    await view().actions.play(5);
    await vi.waitFor(() => expect(view().phone.status).toBe('playing'));
    setEvened(false);
    setEvened(true);
    expect(audio.volumes).toEqual([down(loud), 1, down(loud)]);
    expect(audio.log.filter((line) => line.startsWith('play '))).toHaveLength(1);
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
});
