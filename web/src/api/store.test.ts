import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { type Client, createClient, type Result } from './client';
import { BASE_NOW, SAMPLE_PLACE, SAMPLE_SET_NAMES, type SampleSetName } from './fixtures/sets';
import { needsLook, showName } from './helpers';
import { createSampleServer, sampleListeners } from './sample';
import { createSampleStore, type SampleStoreOptions } from './sampleStore';
import {
  CATCH_UP_MS,
  CATCH_UP_TRIES,
  createStore,
  FIRST_RETRY_MS,
  FIRST_STALL_MS,
  NEXT_ASK_MS,
  type OnAir,
  REFRESH_MS,
  RETRY_MS,
  STALL_MS,
  STEADY_MS,
  type Store,
} from './store';
import type { GuideAnswer, HistoryAnswer, NowAnswer, Station } from './types';

const clock = () => BASE_NOW;
const made: Store[] = [];

function sample(
  set: SampleStoreOptions['set'] = 'house',
  more: Omit<SampleStoreOptions, 'set'> = {},
) {
  const s = createSampleStore({ set, clock, ...more });
  made.push(s.store);
  return s;
}

afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const view = (s: { store: Store }): OnAir => s.store.getSnapshot();

/** The sets of the public site: no streamers. */
const PUBLIC: SampleSetName[] = ['hosted', 'phone'];

// `locked` answers nothing: locked.test.ts
describe.each(SAMPLE_SET_NAMES.filter((name) => name !== 'locked'))(
  'sample set %s',
  (name: SampleSetName) => {
    const site = PUBLIC.includes(name);

    it('shows at once, already filled in', () => {
      const v = view(sample(name));
      expect(v.ready).toBe(true);
      expect(v.connection).toBe('ok');
      expect(v.stations.length).toBe(name === 'padded' ? 18 : 17);
      expect(v.inHouse).toBe(!site);
      expect(v.listener).toEqual(name === 'no-place' ? null : SAMPLE_PLACE);
      // A public site has no saved songs.
      expect(v.saved.data?.items).toHaveLength(site ? 0 : 3);
      expect(v.guide.data?.stations).toHaveLength(v.stations.length);
      expect(v.status.data?.feeds).toHaveLength(v.stations.length);
      expect(Object.keys(v.history)).toHaveLength(v.stations.length);
    });

    it('gives every station a look and a listener count', () => {
      for (const st of view(sample(name)).stations) {
        expect(st.look, st.name).toBeTruthy();
        expect(st.listeners).toBe(sampleListeners(st.slot));
        expect(st.listenersAreSample).toBe(true);
      }
    });

    it('latches at most one key', () => {
      expect(view(sample(name)).stations.filter((s) => s.playing).length).toBeLessThanOrEqual(1);
    });

    it('reaches the same place when it asks the sample server, as a real page would', async () => {
      const s = sample(name, { ask: true });
      expect(view(s).ready).toBe(false);
      const unsubscribe = s.store.subscribe(() => {});
      await vi.waitFor(() => expect(view(s).ready).toBe(true));
      // The public site saves nothing, so it never asks for the list (#212).
      if (site) expect(s.server.calls).not.toContain('GET /api/saved');
      else await vi.waitFor(() => expect(view(s).saved.data).not.toBeNull());
      const v = view(s);
      expect(v.stations).toHaveLength(name === 'padded' ? 18 : 17);
      expect(v.inHouse).toBe(!site);
      expect(v.listener).toEqual(name === 'no-place' ? null : SAMPLE_PLACE);
      expect(v.mode).toBe(site ? 'phone' : 'house');
      unsubscribe();
    });
  },
);

describe('what is playing, where', () => {
  it('house: The Current is latched on every streamer', () => {
    const v = view(sample('house'));
    expect(v.mode).toBe('house');
    expect(v.playingSlot).toBe(7);
    expect(v.playing?.name).toBe('The Current');
    expect(v.houseLive).toBe(true);
    expect(v.phoneLive).toBe(false);
    expect(v.leader?.name).toBe('Living room');
    expect(v.canStop).toBe(true);
    expect(v.stations.every((s) => s.canPlay)).toBe(true);
  });

  it('phone: KEXP plays here and the house is quiet', () => {
    const v = view(sample('phone'));
    expect(v.mode).toBe('phone');
    expect(v.playingSlot).toBe(3);
    expect(v.phoneLive).toBe(true);
    expect(v.houseLive).toBe(false);
  });

  it('stopped: nothing latched, nothing to stop', () => {
    const v = view(sample('stopped'));
    expect(v.playing).toBeNull();
    expect(v.canStop).toBe(false);
  });

  it('switching: the target is being tuned and no key can be pressed', () => {
    const v = view(sample('switching'));
    expect(v.switching).toMatchObject({ slot: 11, name: 'WYEP 91.3' });
    expect(v.stations.find((s) => s.slot === 11)?.tuning).toBe(true);
    expect(v.stations.filter((s) => s.tuning)).toHaveLength(1);
    expect(v.stations.some((s) => s.canPlay)).toBe(false);
    expect(v.canStop).toBe(true);
    // The old station stays latched until the leader says otherwise.
    expect(v.playingSlot).toBe(7);
  });

  it('stale: shows the last good answer, marked', () => {
    const v = view(sample('stale'));
    expect(v.stations.filter((s) => s.stale).map((s) => s.slot)).toEqual([9, 15]);
    expect(v.stations.find((s) => s.slot === 15)?.title).toBeTruthy();
  });

  it('down: a feed that never answered has a note and no song', () => {
    const wnc = view(sample('down')).stations.find((s) => s.slot === 12);
    expect(wnc?.note).toBe('Feed unavailable');
    expect(wnc?.title).toBeUndefined();
    expect(wnc?.songSaved).toBe(false);
  });

  it('down: a feed whose guide knows the show says the programme, not the note (#539)', () => {
    const down = sample('down');
    const sent = down.server.seed().now.stations.find((s) => s.slot === 10);
    const kxlu = view(down).stations.find((s) => s.slot === 10);
    expect(sent?.note).toBe('Feed unavailable');
    expect(kxlu?.note).toBeUndefined();
    expect(kxlu?.kind).toBe('programme');
    expect(kxlu?.title).toBe(showName(sent?.on_now ?? { title: '' }));
    expect(kxlu?.title).toBeTruthy();
    expect(kxlu?.songSaved).toBe(false);
  });

  it('mini-off: the house still plays, one streamer is offline', () => {
    const v = view(sample('mini-off'));
    expect(v.devices.map((d) => d.ok)).toEqual([true, true, false]);
    expect(v.playingSlot).toBe(7);
  });

  it('needs-look: the Status words for each streamer', () => {
    expect(view(sample('needs-look')).devices.map(needsLook)).toEqual([
      '',
      'presets behind',
      'firmware changed',
    ]);
  });

  it('no-youtube: not connected, songs are only saved here', () => {
    const v = view(sample('no-youtube'));
    expect(v.youtube?.connected).toBe(false);
    expect(v.saved.data?.pending).toBe(3);
  });

  it('hosted: no house, so it plays on this phone', () => {
    const v = view(sample('hosted'));
    expect(v.inHouse).toBe(false);
    expect(v.mode).toBe('phone');
    expect(v.devices).toEqual([]);
    expect(v.leader).toBeNull();
  });

  it('puts a real listener count ahead of the sample one', () => {
    const s = sample('house');
    const set = s.server.state.now;
    const st = set.stations[0];
    if (!st) throw new Error('no station');
    st.listeners = 41;
    const real = sample(s.server.state);
    const row = view(real).stations[0];
    expect(row?.listeners).toBe(41);
    expect(row?.listenersAreSample).toBe(false);
  });
});

describe('playing in the house', () => {
  it('latches the key that was pressed, on the sample, with no network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const s = sample('stopped');
    await view(s).actions.play(7);
    expect(s.server.calls).toContain('POST /api/play/7');
    expect(view(s).playingSlot).toBe(7);
    expect(view(s).switching).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows the switch while it is underway, and ignores another key meanwhile', async () => {
    vi.useFakeTimers();
    const s = sample('stopped', { switchMs: 2000 });
    const first = view(s).actions.play(3);
    await vi.advanceTimersByTimeAsync(10);
    expect(view(s).switching).toMatchObject({ slot: 3 });
    expect(view(s).stations.find((r) => r.slot === 3)?.tuning).toBe(true);
    await view(s).actions.play(5); // ignored, like a disabled key
    expect(s.server.calls.filter((c) => c.startsWith('POST /api/play'))).toEqual([
      'POST /api/play/3',
    ]);
    await vi.advanceTimersByTimeAsync(2100);
    await first;
    expect(view(s).switching).toBeNull();
    expect(view(s).playingSlot).toBe(3);
  });

  it('asks again a moment after, then again for the followers', async () => {
    vi.useFakeTimers();
    const s = sample('stopped');
    await view(s).actions.play(3);
    const asked = () => s.server.calls.filter((c) => c === 'GET /api/now').length;
    await vi.advanceTimersByTimeAsync(0);
    const first = asked();
    expect(first).toBeGreaterThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(2600);
    expect(asked()).toBe(first + 1);
    await vi.advanceTimersByTimeAsync(7000);
    expect(asked()).toBe(first + 2);
  });

  it('stops the house, and cancels a switch underway', async () => {
    vi.useFakeTimers();
    const s = sample('house', { switchMs: 3000 });
    const press = view(s).actions.play(8);
    await vi.advanceTimersByTimeAsync(10);
    expect(view(s).switching).toBeTruthy();
    const stopped = view(s).actions.stop();
    expect(view(s).switching).toBeNull();
    await vi.advanceTimersByTimeAsync(3500);
    await Promise.all([press, stopped]);
    expect(view(s).playing).toBeNull();
    expect(view(s).canStop).toBe(false);
    expect(view(s).stopping).toBe(false);
  });

  it('says why when a switch is refused, and keeps the busy switch it was told about', async () => {
    const switching = { slot: 9, name: 'WBGO 88.3', started: BASE_NOW };
    // Someone else's tap got there first: this page did not know yet, and the server says so.
    let taken = false;
    const client = fakeClient({
      play: async () => {
        taken = true;
        return {
          ok: false,
          error: { kind: 'busy', message: 'Switching to WBGO 88.3', status: 409, switching },
        };
      },
      now: async () => ({ ok: true, data: { ...fixedNow(), switching: taken ? switching : null } }),
    });
    const s = createStoreOn(client);
    await vi.waitFor(() => expect(s.getSnapshot().ready).toBe(true));
    await s.getSnapshot().actions.play(2);
    expect(s.getSnapshot().toast).toMatchObject({
      message: 'Switching to WBGO 88.3',
      kind: 'error',
    });
    expect(s.getSnapshot().switching).toMatchObject({ slot: 9 });
  });

  it('names the station it means, and looks again when the lineup has moved on', async () => {
    const old = fixedNow();
    const [one, two] = old.stations as [Station, Station];
    const swapped = [
      { ...two, slot: one.slot },
      { ...one, slot: two.slot },
      ...old.stations.slice(2),
    ];
    const asked: [number, string][] = [];
    const client = fakeClient({
      play: async (slot, name) => {
        asked.push([slot, name]);
        const message = 'The stations have changed. Try again.';
        return { ok: false, error: { kind: 'http', message, status: 409 } };
      },
      now: async () => ({
        ok: true,
        data: { ...fixedNow(), stations: asked.length ? swapped : old.stations },
      }),
    });
    const s = createStoreOn(client);
    await vi.waitFor(() => expect(s.getSnapshot().ready).toBe(true));
    await s.getSnapshot().actions.play(one.slot);
    expect(asked).toEqual([[one.slot, one.name]]);
    expect(s.getSnapshot().toast?.message).toBe('The stations have changed. Try again.');
    expect(s.getSnapshot().stations[0]?.name).toBe(two.name);
  });

  it('warns when the music plays but a streamer would not join', async () => {
    const client = fakeClient({
      play: async () => ({
        ok: true,
        data: { ok: true, noop: false, warnings: ['Kitchen did not join'] },
      }),
    });
    const s = createStoreOn(client);
    await vi.waitFor(() => expect(s.getSnapshot().ready).toBe(true));
    await s.getSnapshot().actions.play(2);
    expect(s.getSnapshot().toast?.message).toBe('Playing, but: Kitchen did not join');
  });
});

describe('playing on this phone', () => {
  it('goes loading, then playing, and the key latches', async () => {
    const s = sample('hosted');
    await view(s).actions.play(5);
    expect(s.audio.log).toEqual([`play ${view(s).stations.find((r) => r.slot === 5)?.url}`]);
    await vi.waitFor(() => expect(view(s).phone).toEqual({ slot: 5, status: 'playing' }));
    expect(view(s).playingSlot).toBe(5);
    expect(view(s).canStop).toBe(true);
    expect(s.server.calls.some((c) => c.startsWith('POST'))).toBe(false);
  });

  it('shows loading as tuning, and counts it as playing', async () => {
    const audio = createSampleAudio({ start: 'hold' });
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    const row = view(s).stations.find((r) => r.slot === 5);
    expect(row).toMatchObject({ playing: true, tuning: true });
    expect(view(s).phone.status).toBe('loading');
    audio.emit('playing');
    expect(view(s).phone.status).toBe('playing');
    audio.emit('waiting');
    expect(view(s).phone.status).toBe('loading');
  });

  it('gives up at once when the browser refuses, and does not call that a lost signal', async () => {
    const s = sample('hosted', { audio: createSampleAudio({ start: 'fail' }) });
    await view(s).actions.play(5);
    expect(view(s).phone).toEqual({ slot: 5, status: 'error' });
    expect(view(s).playing).toBeNull();
    expect(view(s).toast).toBeNull(); // the player says it, with Try again
  });

  it('holds the station when the speaker is paused from outside, and does not try again', async () => {
    vi.useFakeTimers();
    const audio = createSampleAudio();
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    audio.emit('paused'); // a call, another app, the earphones out
    expect(view(s).phone).toEqual({ slot: 5, status: 'paused' });
    expect(view(s).playingSlot).toBe(5);
    expect(view(s).phoneLive).toBe(false);
    expect(view(s).canStop).toBe(true);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(s.audio.log).toHaveLength(1); // it does not fight for the sound
    audio.emit('error'); // the held stream dies on the line: nothing changes
    expect(view(s).phone).toEqual({ slot: 5, status: 'paused' });
  });

  it('plays again by itself when the browser takes the sound back after a call', async () => {
    const audio = createSampleAudio();
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    audio.emit('paused');
    audio.emit('playing');
    expect(view(s).phone).toEqual({ slot: 5, status: 'playing' });
  });

  it('pauses when asked, and Play joins the live stream again', async () => {
    const audio = createSampleAudio();
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    await vi.waitFor(() => expect(view(s).phone.status).toBe('playing'));
    view(s).actions.pausePhone();
    expect(view(s).phone).toEqual({ slot: 5, status: 'paused' });
    expect(audio.log.at(-1)).toBe('pause');
    audio.emit('paused'); // the pause the page asked for, arriving: nothing new
    expect(view(s).phone.status).toBe('paused');
    await view(s).actions.resumePhone();
    const url = view(s).stations.find((r) => r.slot === 5)?.url;
    expect(audio.log.at(-1)).toBe(`play ${url}`); // the stream again, not the old buffer
    await vi.waitFor(() => expect(view(s).phone.status).toBe('playing'));
    await view(s).actions.stop();
    expect(view(s).phone).toEqual({ slot: null, status: 'stopped' });
  });

  it('does nothing about a key that is already playing here, and stops on Stop', async () => {
    const s = sample('hosted');
    await view(s).actions.play(5);
    await vi.waitFor(() => expect(view(s).phone.status).toBe('playing'));
    await view(s).actions.play(5);
    expect(s.audio.log).toHaveLength(1);
    await view(s).actions.stop();
    expect(s.audio.log.at(-1)).toBe('stop');
    expect(view(s).phone).toEqual({ slot: null, status: 'stopped' });
  });

  it('will not play a station that has no stream', async () => {
    const s = sample('hosted');
    const set = s.server.state;
    const st = set.now.stations[0];
    if (st) st.url = '';
    const t = sample(set);
    await view(t).actions.play(1);
    expect(view(t).toast?.message).toBe('No stream URL available for KUTX 98.9');
    expect(view(t).phone.slot).toBeNull();
  });
});

describe('getting a dropped stream back on this phone', () => {
  /** A phone that has been playing station 5, on a speaker that then waits to be told. */
  async function dropped(event: 'error' | 'ended' = 'error') {
    vi.useFakeTimers();
    const audio = createSampleAudio({ start: 'hold' });
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    audio.emit('playing');
    audio.emit(event);
    const plays = () => audio.log.filter((l) => l.startsWith('play ')).length;
    return { s, audio, plays };
  }

  it.each(['error', 'ended'] as const)('tries again after a stream raises %s', async (event) => {
    const { s, audio, plays } = await dropped(event);
    expect(view(s).phone).toEqual({ slot: 5, status: 'loading', catching: true }); // one hiccup says nothing
    expect(plays()).toBe(1);
    // Silence starts at once: the browser must still have a player when the next try replaces this one.
    expect(audio.log.at(-1)).toBe('bridge');
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0);
    expect(plays()).toBe(2);
    audio.emit('playing');
    expect(view(s).phone).toEqual({ slot: 5, status: 'playing' });
  });

  it('waits longer each time, says the signal is gone, and in the end gives up', async () => {
    const { s, audio, plays } = await dropped();
    for (const [i, wait] of RETRY_MS.entries()) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(plays(), `try ${i}`).toBe(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(plays(), `try ${i}`).toBe(i + 2);
      audio.emit('error');
      if (i + 1 < RETRY_MS.length) {
        expect(view(s).phone).toEqual({ slot: 5, status: 'loading', lost: true, catching: true });
      }
    }
    expect(view(s).phone).toEqual({ slot: 5, status: 'error', lost: true, spent: true });
    expect(audio.log.at(-1)).toBe('pause'); // which also ends the silence
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(plays()).toBe(RETRY_MS.length + 1); // an end to it
  });

  it('takes a stream that goes quiet for good as dropped', async () => {
    const { s, audio, plays } = await dropped('error');
    await vi.advanceTimersByTimeAsync(1000);
    audio.emit('playing');
    audio.emit('waiting'); // silence, and no word from the browser
    await vi.advanceTimersByTimeAsync(STALL_MS - 1);
    expect(plays()).toBe(2);
    await vi.advanceTimersByTimeAsync(1 + (RETRY_MS[1] ?? 0));
    expect(plays()).toBe(3);
    expect(view(s).phone.lost).toBe(true);
  });

  // Miles, 26 Dec 2026: "Hold, then say so".
  it('keeps the station on through it, as nobody tuned', async () => {
    const { s, audio } = await dropped();
    const row = () => view(s).stations.find((r) => r.slot === 5);
    expect(row()).toMatchObject({ playing: true, tuning: false, catchingUp: true });
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0); // it joins again
    audio.emit('waiting');
    expect(row()).toMatchObject({ playing: true, tuning: false, catchingUp: true });
    audio.emit('playing');
    expect(row()).toMatchObject({ playing: true, tuning: false, catchingUp: false });
    audio.emit('waiting');
    expect(row()).toMatchObject({ tuning: false, catchingUp: true });
  });

  it('is somebody tuning when somebody pressed: another key, Play after a pause, a try by hand', async () => {
    const { s, audio } = await dropped();
    const row = (slot: number) => view(s).stations.find((r) => r.slot === slot);
    await view(s).actions.play(5); // while it is being got back
    expect(row(5)).toMatchObject({ tuning: true, catchingUp: false });
    audio.emit('playing');
    view(s).actions.pausePhone();
    await view(s).actions.resumePhone();
    expect(row(5)).toMatchObject({ tuning: true, catchingUp: false });
    audio.emit('playing');
    audio.emit('waiting');
    await view(s).actions.play(7);
    expect(row(7)).toMatchObject({ tuning: true, catchingUp: false });
    expect(row(5)).toMatchObject({ playing: false, catchingUp: false });
  });

  it('leaves a short buffering alone', async () => {
    const { audio, plays } = await dropped('error');
    await vi.advanceTimersByTimeAsync(1000);
    audio.emit('playing');
    audio.emit('waiting');
    await vi.advanceTimersByTimeAsync(STALL_MS / 2);
    audio.emit('playing');
    await vi.advanceTimersByTimeAsync(STALL_MS * 2);
    expect(plays()).toBe(2);
  });

  it('starts from the first wait again once the sound has been steady', async () => {
    const { s, audio, plays } = await dropped();
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0);
    audio.emit('playing');
    await vi.advanceTimersByTimeAsync(STEADY_MS);
    audio.emit('error');
    expect(view(s).phone.lost).toBeUndefined();
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0);
    expect(plays()).toBe(3);
  });

  it('a stream that never played is not tried again', async () => {
    vi.useFakeTimers();
    const audio = createSampleAudio({ start: 'hold' });
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    audio.emit('error');
    expect(view(s).phone).toEqual({ slot: 5, status: 'error', lost: true, unheard: true });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(audio.log.filter((l) => l.startsWith('play '))).toHaveLength(1);
  });

  it('gives a first start longer than a stream that has been heard', async () => {
    vi.useFakeTimers();
    const audio = createSampleAudio({ start: 'hold' });
    const s = sample('hosted', { audio });
    await view(s).actions.play(5);
    await vi.advanceTimersByTimeAsync(FIRST_STALL_MS - 1);
    expect(view(s).phone).toEqual({ slot: 5, status: 'loading' });
    await vi.advanceTimersByTimeAsync(1);
    expect(view(s).phone).toEqual({ slot: 5, status: 'error', lost: true, unheard: true });
  });

  it('does not sit out the wait when the network comes back', async () => {
    const { s, plays } = await dropped();
    const unsubscribe = s.store.subscribe(() => {});
    window.dispatchEvent(new Event('online'));
    expect(plays()).toBe(2);
    unsubscribe();
  });

  it('covers a try made before the silence was called a drop, and Play after a pause', async () => {
    const { s, audio } = await dropped();
    const unsubscribe = s.store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0);
    audio.emit('playing');
    audio.emit('waiting'); // the network comes back before the stall is up
    window.dispatchEvent(new Event('online'));
    expect(audio.log.slice(-2)).toEqual(['bridge', expect.stringMatching(/^play /)]);
    view(s).actions.pausePhone();
    void view(s).actions.resumePhone();
    expect(audio.log.slice(-2)).toEqual(['bridge', expect.stringMatching(/^play /)]);
    unsubscribe();
  });

  it('a tap tries at once, and Stop or Pause ends the trying', async () => {
    const { s, audio, plays } = await dropped();
    void view(s).actions.play(5);
    expect(plays()).toBe(2);
    audio.emit('error');
    view(s).actions.pausePhone();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(plays()).toBe(2);
    expect(view(s).phone.status).toBe('paused');
    void view(s).actions.resumePhone();
    audio.emit('error'); // still no signal: the station has played, so it keeps trying
    expect(view(s).phone.status).toBe('loading');
    await view(s).actions.stop();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(plays()).toBe(3);
  });
});

describe('news while this phone plays with the page hidden', () => {
  const hide = (hidden: boolean) =>
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  afterEach(() => {
    Reflect.deleteProperty(document, 'hidden');
  });

  it('keeps asking while the phone plays, and not once it is paused', async () => {
    vi.useFakeTimers();
    const s = sample('hosted', { audio: createSampleAudio({ start: 'hold' }) });
    const asked = () => s.server.calls.filter((c) => c === 'GET /api/now').length;
    // A sample store does not poll: make one that does, on the same pretend server.
    const audio = createSampleAudio();
    const store = createStore({
      client: createClient({ fetch: s.server.fetch }),
      audio,
      storage: null,
      clock,
    });
    made.push(store);
    store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    await store.getSnapshot().actions.play(5);
    await vi.advanceTimersByTimeAsync(0); // the one that says it has started
    hide(true);
    const before = asked();
    await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
    expect(asked()).toBe(before + 3);
    store.getSnapshot().actions.pausePhone();
    await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
    expect(asked()).toBe(before + 4); // the one that says it has stopped, and no more
  });
});

describe('being counted as a listener (#98)', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'hidden');
  });

  /** A store that polls, on a pretend server that notes what each ask of `/api/now` said. */
  async function on(set: 'hosted' | 'house', start: 'play' | 'hold' = 'play') {
    vi.useFakeTimers();
    const s = sample(set);
    const said: (string | undefined)[] = [];
    const audio = createSampleAudio({ start });
    const store = createStore({
      client: createClient({
        fetch: (path, init) => {
          if (path === '/api/now') {
            said.push((init?.headers as Record<string, string> | undefined)?.['X-Listening']);
          }
          return s.server.fetch(path, init);
        },
      }),
      audio,
      storage: null,
      clock,
    });
    made.push(store);
    store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    const view = () => store.getSnapshot();
    const [one, two] = view().stations.map((x) => x.slot) as [number, number];
    return { view, audio, said, one, two, told: () => said.filter((x) => x !== undefined) };
  }

  const ID = /^(\d+)\.([0-9a-f]{32})$/;

  it('says nothing while nothing plays', async () => {
    const t = await on('hosted');
    await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
    expect(t.told()).toEqual([]);
  });

  it('says so as it starts and at every ask, and once that it stopped', async () => {
    const t = await on('hosted');
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(0);
    const [first = ''] = t.told();
    const [, slot, id] = ID.exec(first) ?? [];
    expect(Number(slot)).toBe(t.one);
    await vi.advanceTimersByTimeAsync(2 * REFRESH_MS);
    expect(t.told()).toEqual([first, first, first]);
    await t.view().actions.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.told().at(-1)).toBe(`0.${id}`);
    const count = t.told().length;
    await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
    expect(t.told()).toHaveLength(count);
    // the next time is another listener as far as anyone can tell
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(0);
    expect(ID.exec(t.told().at(-1) ?? '')?.[2]).not.toBe(id);
  });

  it('keeps its id from one station to the next', async () => {
    const t = await on('hosted');
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(0);
    await t.view().actions.play(t.two);
    await vi.advanceTimersByTimeAsync(0);
    const [a, b] = [t.told()[0] ?? '', t.told().at(-1) ?? ''];
    expect(b).toBe(a.replace(/^\d+/, String(t.two)));
    expect(t.told().some((x) => x.startsWith('0.'))).toBe(false);
  });

  it('a pause says it stopped, with the page hidden too', async () => {
    const t = await on('hosted');
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(0);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    t.view().actions.pausePhone();
    await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
    expect(t.told().filter((x) => x.startsWith('0.'))).toHaveLength(1);
    expect(t.told().at(-1)).toMatch(/^0\./);
  });

  it('a stream that has not made a sound is not listening, and a hiccup is not a stop', async () => {
    const waiting = await on('hosted', 'hold');
    await waiting.view().actions.play(waiting.one);
    await vi.advanceTimersByTimeAsync(0);
    expect(waiting.told()).toEqual([]);

    const t = await on('hosted');
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(0);
    const before = t.said.length;
    t.audio.emit('waiting');
    t.audio.emit('playing');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.said).toHaveLength(before);
  });

  it("says nothing on the Mac's dashboard, which counts nobody", async () => {
    const t = await on('house');
    await t.view().actions.play(t.one);
    await vi.advanceTimersByTimeAsync(2 * REFRESH_MS);
    expect(t.told()).toEqual([]);
  });
});

describe('which version it is decides where it plays (#388)', () => {
  /** A device that chose This phone, and played KEXP on it, before the switch went. */
  const chosePhone = () => {
    const kept = new Map([
      ['mode', 'device'],
      ['last', JSON.stringify({ name: 'KEXP 90.3', as: 'on' })],
    ]);
    return {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
  };

  async function open(set: SampleSetName) {
    const server = createSampleServer({ set });
    const audio = createSampleAudio();
    const store = createStoreOn(createClient({ fetch: server.fetch }), {
      audio,
      storage: chosePhone(),
      poll: false,
    });
    await store.getSnapshot().actions.refresh();
    return { server, audio, now: () => store.getSnapshot() };
  }

  it("the Mac's page plays on the speakers only, whatever this device chose before", async () => {
    const { server, audio, now } = await open('stopped');
    expect(now()).toMatchObject({ mode: 'house', place: 'house', last: null });
    await now().actions.play(3);
    await now().actions.resumePhone(3); // what a lock screen would ask
    await now().actions.stop();
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([
      expect.stringMatching('POST /api/play/3'),
      'POST /api/stop',
    ]);
    expect(audio.log).toEqual([]);
    expect(now().phone).toEqual({ slot: null, status: 'stopped' });
  });

  it('the public site plays on this device only', async () => {
    const { server, audio, now } = await open('hosted');
    expect(now()).toMatchObject({ mode: 'phone', place: 'phone' });
    await now().actions.play(5);
    expect(audio.log.at(-1)).toMatch(/^play /);
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it("before the first answer the Mac's build is the house's", () => {
    const store = createStoreOn(fakeClient(), { poll: false });
    expect(store.getSnapshot()).toMatchObject({ ready: false, inHouse: false, mode: 'house' });
  });

  it('survives a device that will not store anything', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const store = createStoreOn(fakeClient(), { storage: { getItem: blocked, setItem: blocked } });
    await vi.waitFor(() => expect(store.getSnapshot().ready).toBe(true));
  });
});

describe('saving, sharing and the saved list', () => {
  it('saves to YouTube Music when connected, and remembers the song is saved', async () => {
    const s = sample('house');
    const v = view(s);
    const row = v.stations.find((r) => r.slot === 1);
    if (!row?.title) throw new Error('no song');
    expect(v.isSaved(row.title, row.artist)).toBe(false);
    const result = await v.actions.save({
      station: row.name,
      title: row.title,
      artist: row.artist,
      album: row.album,
    });
    expect(result?.status).toBe('added');
    expect(view(s).isSaved(row.title, row.artist)).toBe(true);
    expect(view(s).isSaved(row.title.toUpperCase(), `${row.artist} feat. Someone`)).toBe(true);
    expect(view(s).stations[0]?.songSaved).toBe(true);
    expect(view(s).savedCount).toBe(4);
    expect(view(s).toast).toMatchObject({
      kind: 'ok',
      message: 'Added to "On Air, late evenings" on YouTube Music',
    });
    expect(view(s).isSaving(row.title, row.artist)).toBe(false);
    await vi.waitFor(() => expect(view(s).saved.data?.items).toHaveLength(4));
  });

  it('keeps a song only here when YouTube Music is not connected', async () => {
    const s = sample('no-youtube');
    await view(s).actions.save({
      station: 'KUTX 98.9',
      title: 'Hot Blooded',
      artist: 'New Constellations',
    });
    expect(view(s).toast).toMatchObject({
      kind: 'warn',
      message: 'Saved locally. Connect YouTube Music once to add it to your playlist.',
    });
    expect(view(s).isSaved('Hot Blooded', 'New Constellations')).toBe(true);
  });

  it('says so when the song is already in the playlist, and counts it once', async () => {
    const s = sample('house');
    const song = {
      station: 'KEXP 90.3',
      title: 'Hold the Light',
      artist: 'The Velvet Cartographers',
    };
    const first = await view(s).actions.save(song);
    expect(first?.status).toBe('already_saved');
    expect(view(s).toast?.message).toBe('Already in "On Air, late evenings"');
    expect(view(s).savedCount).toBe(3);
  });

  it('shows a refusal in a toast', async () => {
    const s = sample('house');
    const result = await view(s).actions.save({ station: 'KEXP 90.3', title: '' });
    expect(result).toBeNull();
    expect(view(s).toast).toMatchObject({
      kind: 'error',
      message: 'Station and title are required',
    });
  });

  it('does not save the same song twice at the same time', async () => {
    const s = sample('house', { latencyMs: 0 });
    const song = { station: 'KUTX 98.9', title: 'Brand New', artist: 'Someone' };
    const a = view(s).actions.save(song);
    const b = view(s).actions.save(song);
    expect(await b).toBeNull();
    expect((await a)?.status).toBe('added');
    expect(s.server.calls.filter((c) => c === 'POST /api/save')).toHaveLength(1);
  });

  describe('share', () => {
    const song = { station: 'KEXP 90.3', title: 'Aquemini', artist: 'Outkast' };

    afterEach(() => {
      Reflect.deleteProperty(navigator, 'share');
      Reflect.deleteProperty(navigator, 'canShare');
      Reflect.deleteProperty(navigator, 'clipboard');
      Reflect.deleteProperty(window, 'isSecureContext');
    });

    const secure = () =>
      Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });

    it('asks to set up YouTube Music when there is no way to find the song', async () => {
      const s = sample('no-youtube');
      const done = await view(s).actions.share(song);
      expect(done).toEqual({
        kind: 'failed',
        message: 'Connect YouTube Music first to share direct song links',
      });
      expect(view(s).toast?.kind).toBe('error');
    });

    it("hands the link to the phone's share sheet when it has one", async () => {
      secure();
      const share = vi.fn(async () => {});
      Object.defineProperty(navigator, 'share', { value: share, configurable: true });
      const s = sample('house');
      expect(await view(s).actions.share(song)).toEqual({ kind: 'shared' });
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Aquemini - Outkast',
          url: expect.stringContaining('music.youtube.com'),
        }),
      );
    });

    it('treats a closed share sheet as done', async () => {
      secure();
      Object.defineProperty(navigator, 'share', {
        value: async () => {
          throw new DOMException('closed', 'AbortError');
        },
        configurable: true,
      });
      expect(await view(sample('house')).actions.share(song)).toEqual({ kind: 'cancelled' });
    });

    it('copies the message when there is no share sheet', async () => {
      secure();
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      const s = sample('house');
      expect(await view(s).actions.share(song)).toEqual({ kind: 'copied' });
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('Aquemini by Outkast on KEXP 90.3'),
      );
      expect(view(s).toast).toMatchObject({ kind: 'ok', message: 'Link copied to clipboard' });
    });

    it('offers the text to copy by hand when nothing else works', async () => {
      document.execCommand = vi.fn(() => false);
      const done = await view(sample('house')).actions.share(song);
      expect(done.kind).toBe('copy-dialog');
      if (done.kind === 'copy-dialog') expect(done.text).toContain('Aquemini');
    });
  });

  it('syncs what is waiting and reloads the list', async () => {
    const s = sample('house');
    const done = await view(s).actions.syncSaved();
    expect(done).toMatchObject({ ok: true, synced: 1, remaining: 0 });
    expect(view(s).toast).toMatchObject({ kind: 'ok', message: 'Synced 1 song' });
    await vi.waitFor(() => expect(view(s).saved.data?.pending).toBe(0));
  });

  it('says what is wrong when YouTube Music is not connected', async () => {
    const s = sample('no-youtube');
    await view(s).actions.syncSaved();
    expect(view(s).toast).toMatchObject({ kind: 'error', message: 'Connect YouTube Music first' });
  });
});

describe('what is read on request', () => {
  it('reads the Last 10 of any station, not only the playing one', async () => {
    const s = sample('house', { ask: true });
    await view(s).actions.loadHistory(13);
    const h = view(s).history[13];
    expect(h?.data?.name).toBe('104.5 Dave FM');
    expect(h?.data?.entries).toHaveLength(10);
    expect(h?.error).toBeNull();
    expect(s.server.calls).toContain('GET /api/history/13');
  });

  it('keeps the last good list when a read fails, and says why', async () => {
    const calls: number[] = [];
    const client = fakeClient({
      history: async (slot) => {
        calls.push(slot);
        return calls.length === 1
          ? { ok: true, data: { slot, name: nameAt(3), entries: [] } }
          : { ok: false, error: { kind: 'network', message: 'Dashboard server not reachable' } };
      },
    });
    const store = createStoreOn(client);
    await store.getSnapshot().actions.loadHistory(3);
    await store.getSnapshot().actions.loadHistory(3);
    const h = store.getSnapshot().history[3];
    expect(h?.data).toEqual({ slot: 3, name: nameAt(3), entries: [] });
    expect(h?.error).toBe('Dashboard server not reachable');
    expect(h?.loading).toBe(false);
  });

  it('loads the Guide, Status and version when asked', async () => {
    const s = sample('house', { ask: true });
    await Promise.all([
      view(s).actions.loadGuide(),
      view(s).actions.loadStatus(),
      view(s).actions.loadVersion(),
    ]);
    expect(view(s).guide.data?.ready).toBe(true);
    expect(view(s).status.data?.feeds.length).toBe(17);
    expect(view(s).version.data?.commit).toBeTruthy();
  });

  it('writes presets to one streamer and reads Status again', async () => {
    const s = sample('needs-look');
    const kitchen = view(s).devices[1];
    if (!kitchen) throw new Error('no streamer');
    const result = await view(s).actions.applyPresets(kitchen.ip);
    expect(result).toMatchObject({ ok: true, data: { written: 2 } });
    await vi.waitFor(() => expect(view(s).devices[1]?.presets?.behind).toBe(0));
  });
});

describe('the clock', () => {
  it("measures by the server's clock, not the phone's", () => {
    const seed = { ...sampleSeed(), now: { ...fixedNow(), now: 5000 } };
    let local = 4000;
    const store = createStoreOn(fakeClient(), { seed, clock: () => local, poll: false });
    expect(store.getSnapshot().serverNow()).toBe(5000);
    local += 60; // a minute later by the phone's clock
    expect(store.getSnapshot().serverNow()).toBe(5060);
  });
});

describe('polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  function counting(age: () => number, extra: Partial<NowAnswer> = {}) {
    let n = 0;
    const client = fakeClient({
      now: async () => {
        n++;
        return { ok: true, data: { ...fixedNow(), age: age(), ...extra } };
      },
    });
    return { client, count: () => n };
  }

  it("passes on the server's listener, and null for a server that sends none", async () => {
    const austin = { lat: 30.3, lon: -97.7, city: 'Austin' };
    const answers: Partial<NowAnswer>[] = [{ listener: austin }, { listener: undefined }];
    const client = fakeClient({
      now: async () => ({ ok: true, data: { ...fixedNow(), ...answers.shift() } }),
    });
    const store = createStoreOn(client);
    expect(store.getSnapshot().listener).toBeNull(); // nothing has answered yet
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().listener).toEqual(austin);
    await store.getSnapshot().actions.refresh();
    expect(store.getSnapshot().listener).toBeNull();
  });

  it('asks at once, then every 30 seconds while the page is visible', async () => {
    const { client, count } = counting(() => 1);
    const store = createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    expect(count()).toBe(1);
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(count()).toBe(2);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
    expect(count()).toBe(4);
    expect(store.getSnapshot().connection).toBe('ok');
  });

  it('asks just after the server has newer cards, when it says when that is', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // 2.5 s after
    let next: number | undefined = 10;
    let n = 0;
    const client = fakeClient({
      now: async () => {
        n++;
        return { ok: true, data: { ...fixedNow(), age: 1, next_look: next } };
      },
    });
    createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(12_400);
    expect(n).toBe(1);
    next = 0; // whatever it says, not at once
    await vi.advanceTimersByTimeAsync(200);
    expect(n).toBe(2);
    await vi.advanceTimersByTimeAsync(NEXT_ASK_MS[0] - 200);
    expect(n).toBe(2);
    next = undefined; // an older server: every 30 seconds
    await vi.advanceTimersByTimeAsync(300);
    expect(n).toBe(3);
    await vi.advanceTimersByTimeAsync(REFRESH_MS - 1000);
    expect(n).toBe(3);
    await vi.advanceTimersByTimeAsync(1000);
    expect(n).toBe(4);
  });

  it('goes over to the next song when its listener hears it, later after a stall (#273)', async () => {
    const base = fixedNow();
    const [first] = base.stations;
    if (!first) throw new Error('no stations');
    const timed = {
      ...first,
      title: 'New',
      artist: 'B',
      live_at: base.now,
      starts_behind: 10,
      before: { title: 'Old', artist: 'A' },
    };
    const { devices: _, ...phoneOnly } = base;
    const began = Date.now();
    const client = fakeClient({
      now: async () => ({
        ok: true,
        data: {
          ...phoneOnly,
          age: 1,
          now: base.now + (Date.now() - began) / 1000,
          stations: [timed, ...base.stations.slice(1)],
        },
      }),
    });
    const audio = createSampleAudio();
    const store = createStore({ client, audio, storage: null, clock: () => Date.now() / 1000 });
    made.push(store);
    store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    const title = () => store.getSnapshot().stations[0]?.title;
    expect(title()).toBe('Old');
    await store.getSnapshot().actions.play(first.slot);
    audio.setLate(6);
    await vi.advanceTimersByTimeAsync(10_500); // when it would have come without the stall
    expect(title()).toBe('Old');
    await vi.advanceTimersByTimeAsync(6000);
    expect(title()).toBe('New');
  });

  it('does not ask while the page is hidden, and asks as it comes back', async () => {
    // No streamers, so nothing plays in a house that the tab's title would have to follow.
    const { client, count } = counting(() => 1, { devices: [] });
    createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    let hidden = true;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(count()).toBe(1);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(count()).toBe(2);
  });

  it('keeps asking with the page hidden while the house plays, for the tab title', async () => {
    const answer = (state: string) => ({
      ...fixedNow(),
      age: 1,
      devices: [{ ip: '10.0.0.1', name: 'Kitchen', ok: true, leader: true, state, slot: 1 }],
    });
    let state = 'play';
    let n = 0;
    const client = fakeClient({
      now: async () => {
        n++;
        return { ok: true, data: answer(state) };
      },
    });
    createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
    expect(n).toBe(3);
    // A streamer that is still loading is on its way to playing: ask again (a preset pressed
    // elsewhere).
    state = 'loading';
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
    expect(n).toBe(5);
    // The house stops: one answer says so, and the asking ends.
    state = 'stop';
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(n).toBe(6);
  });

  it('stops asking when nothing is looking any more', async () => {
    const { client, count } = counting(() => 1);
    const store = createStore({ client, audio: createSampleAudio(), storage: null });
    made.push(store);
    const off = store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    off();
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(count()).toBe(1);
  });

  it('looks again soon when the answer is old, a few times and then stops', async () => {
    const { client, count } = counting(() => 120);
    const store = createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().refreshing).toBe(true);
    expect(count()).toBe(1);
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS);
    expect(count()).toBe(2);
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 10);
    // The first look, six catch-ups, and no more until the next regular one.
    expect(count()).toBe(1 + CATCH_UP_TRIES);
  });

  it('starts counting catch-ups again once an answer is fresh', async () => {
    let age = 120;
    const { client, count } = counting(() => age);
    createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 2);
    age = 3;
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 2);
    const settled = count();
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 5);
    expect(count()).toBe(settled);
    age = 120;
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 20);
    expect(count()).toBeGreaterThanOrEqual(settled + 1 + CATCH_UP_TRIES);
  });

  it('keeps asking quickly while a switch is underway', async () => {
    const { client, count } = counting(() => 1, {
      switching: { slot: 2, name: 'KEXP 90.3', started: 1 },
    });
    createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(CATCH_UP_MS * 4 + 10);
    expect(count()).toBeGreaterThanOrEqual(5);
  });

  it('is "not reachable" at once when there never was an answer', async () => {
    const store = createStoreOn(fakeClient({ now: async () => down() }));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().connection).toBe('down');
    expect(store.getSnapshot().ready).toBe(true);
    expect(store.getSnapshot().stations).toEqual([]);
  });

  it.each([[{}], [[]], ['ok'], [null], [{ error: 'x' }], [{ stations: null }]])(
    'takes an answer that is no lineup (%j) for none',
    async (body: unknown) => {
      let data: unknown = body;
      const store = createStoreOn(
        fakeClient({ now: async () => ({ ok: true, data: data as NowAnswer }) }),
      );
      await vi.advanceTimersByTimeAsync(0);
      expect(store.getSnapshot().connection).toBe('down');
      data = fixedNow();
      await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS[0] as number);
      expect(store.getSnapshot().connection).toBe('ok');
      expect(store.getSnapshot().stations.length).toBeGreaterThan(0);
    },
  );

  it('asks again soon while it has nothing to show, then only as often as ever', async () => {
    let asks = 0;
    const store = createStoreOn(
      fakeClient({
        now: async () => {
          asks++;
          return down();
        },
      }),
      { poll: false },
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(asks).toBe(1);
    let due = 1;
    for (const wait of FIRST_RETRY_MS) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(asks).toBe(due);
      await vi.advanceTimersByTimeAsync(1);
      expect(asks).toBe(++due);
    }
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(asks).toBe(due);
    store.destroy();
  });

  it('asks at once when the network comes back to a page with nothing on it', async () => {
    let answer: 'ok' | 'down' = 'down';
    const store = createStoreOn(
      fakeClient({
        now: async () => (answer === 'ok' ? { ok: true, data: fixedNow() } : down()),
      }),
      { poll: false },
    );
    await vi.advanceTimersByTimeAsync(0);
    answer = 'ok';
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().connection).toBe('ok');
  });

  it('bears one missed answer, and gives up after two, keeping what it had', async () => {
    let answer: 'ok' | 'down' = 'ok';
    const client = fakeClient({
      now: async () => (answer === 'ok' ? { ok: true, data: fixedNow() } : down()),
    });
    const store = createStoreOn(client);
    await vi.advanceTimersByTimeAsync(0);
    answer = 'down';
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(store.getSnapshot().connection).toBe('ok');
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(store.getSnapshot().connection).toBe('down');
    expect(store.getSnapshot().stations.length).toBeGreaterThan(0);
    answer = 'ok';
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(store.getSnapshot().connection).toBe('ok');
  });

  it('puts a toast away after a few seconds', async () => {
    const store = createStoreOn(fakeClient());
    store.getSnapshot().actions.toast('Hello', 'ok');
    expect(store.getSnapshot().toast).toMatchObject({ message: 'Hello', kind: 'ok' });
    await vi.advanceTimersByTimeAsync(4100);
    expect(store.getSnapshot().toast).toBeNull();
    store.getSnapshot().actions.toast('Again');
    store.getSnapshot().actions.dismissToast();
    expect(store.getSnapshot().toast).toBeNull();
  });
});

/** The sample lineup's own name for a key: an answer for any other station is not kept. */
const nameAt = (slot: number) => sampleSeed().now.stations.find((s) => s.slot === slot)?.name ?? '';

/** A promise a test settles by hand, so the first ask can finish last. */
function later<T>() {
  let settle: (v: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('only the latest answer lands', () => {
  const guideOf = (name: string): Result<GuideAnswer> => ({
    ok: true,
    data: {
      now: 1,
      ready: true,
      stations: [{ slot: 1, name, state: 'ok', scraped: false, shows: [] }],
    },
  });

  it.each(['loadGuide', 'loadStatus', 'loadSaved', 'loadVersion'] as const)(
    '%s: a slow earlier ask cannot overwrite a newer one',
    async (load) => {
      const slow = later<Result<unknown>>();
      const fast = later<Result<unknown>>();
      const queue = [slow, fast];
      const next = () => (queue.shift() as ReturnType<typeof later<Result<unknown>>>).promise;
      const key = load.slice(4).toLowerCase() as 'guide' | 'status' | 'saved' | 'version';
      const client = fakeClient({ [key]: next } as Partial<Client>);
      const store = createStoreOn(client, { poll: false });
      await vi.waitFor(() => expect(store.getSnapshot().ready).toBe(true));
      // The first look may itself have asked for the saved list: start the two asks under test fresh.
      queue.length = 0;
      queue.push(slow, fast);
      const first = store.getSnapshot().actions[load]();
      const second = store.getSnapshot().actions[load]();
      const payload = (n: string) =>
        ({
          ok: true,
          data: key === 'saved' ? { items: [], youtube: null, pending: 0, n } : { n },
        }) as Result<unknown>;
      fast.settle(payload('new'));
      await second;
      slow.settle(payload('old'));
      await first;
      expect((store.getSnapshot()[key].data as unknown as { n: string }).n).toBe('new');
      expect(store.getSnapshot()[key].loading).toBe(false);
    },
  );

  it('does not let a slow earlier failure replace a newer good answer with an error', async () => {
    const slow = later<Result<GuideAnswer>>();
    const queue = [slow.promise, Promise.resolve(guideOf('Fresh'))];
    const store = createStoreOn(
      fakeClient({ guide: () => queue.shift() as Promise<Result<GuideAnswer>> }),
      { poll: false },
    );
    const first = store.getSnapshot().actions.loadGuide();
    await store.getSnapshot().actions.loadGuide();
    slow.settle(down());
    await first;
    expect(store.getSnapshot().guide.data?.stations[0]?.name).toBe('Fresh');
    expect(store.getSnapshot().guide.error).toBeNull();
  });

  const past = (slot: number, name: string, title: string): Result<HistoryAnswer> => ({
    ok: true,
    data: { slot, name, entries: [{ seen: 1, station: name, title }] },
  });
  const top = (store: Store, slot: number) =>
    store.getSnapshot().history[slot]?.data?.entries[0]?.title;

  it("keeps each station's Last 10 to its latest answer, and slots apart", async () => {
    const slow = later<Result<HistoryAnswer>>();
    const queue = [slow.promise, Promise.resolve(past(3, nameAt(3), 'new'))];
    const store = createStoreOn(
      fakeClient({
        history: (slot: number) =>
          slot === 3
            ? (queue.shift() as Promise<Result<HistoryAnswer>>)
            : Promise.resolve(past(slot, nameAt(slot), 'other')),
      }),
      { poll: false },
    );
    const first = store.getSnapshot().actions.loadHistory(3);
    await store.getSnapshot().actions.loadHistory(3);
    // Another slot asked meanwhile is its own thing: it must not cancel slot 3's answer.
    await store.getSnapshot().actions.loadHistory(5);
    slow.settle(past(3, nameAt(3), 'old'));
    await first;
    expect(top(store, 3)).toBe('new');
    expect(top(store, 5)).toBe('other');
  });

  it('lets the older of two overlapping asks for different slots both land', async () => {
    const slow = later<Result<HistoryAnswer>>();
    const store = createStoreOn(
      fakeClient({
        history: (slot: number) =>
          slot === 3 ? slow.promise : Promise.resolve(past(slot, nameAt(slot), 'five')),
      }),
      { poll: false },
    );
    const three = store.getSnapshot().actions.loadHistory(3);
    await store.getSnapshot().actions.loadHistory(5);
    slow.settle(past(3, nameAt(3), 'three'));
    await three;
    expect(top(store, 3)).toBe('three');
  });
});

describe('a lineup that changes under an open page (#257)', () => {
  const lineup = (...names: string[]): NowAnswer => {
    const now = structuredClone(sampleSeed().now);
    now.stations = names.map((name, i) => {
      const st = now.stations.find((s) => s.name === name);
      if (!st) throw new Error(`no ${name}`);
      return { ...st, slot: i + 1 };
    });
    return now;
  };
  const past = (slot: number, name: string): Result<HistoryAnswer> => ({
    ok: true,
    data: { slot, name, entries: [{ seen: 1, station: name, title: `A song on ${name}` }] },
  });
  const OLD = ['KUTX 98.9', 'KEXP 90.3', 'The Current'];
  const NEW = ['KUTX 98.9', 'WXPN 88.5', 'KEXP 90.3'];

  /** The Mac's page, or with `site` the public one. */
  function open(over: Partial<Client> = {}, { site = false } = {}) {
    const audio = createSampleAudio();
    let names = OLD;
    const store = createStoreOn(
      fakeClient({
        now: async () => {
          const data = lineup(...names);
          if (site) delete data.devices;
          return { ok: true, data };
        },
        history: async (slot) => past(slot, names[slot - 1] ?? ''),
        ...over,
      }),
      { poll: false, audio, storage: null },
    );
    return { store, audio, change: () => (names = NEW), actions: store.getSnapshot().actions };
  }

  it('keeps what this phone plays with its station, not with its key', async () => {
    const { store, audio, change, actions } = open({}, { site: true });
    await actions.refresh();
    await actions.play(2);
    audio.emit('playing');
    const played = audio.log.length;
    change();
    await actions.refresh();
    const v = store.getSnapshot();
    expect(v.phone).toMatchObject({ slot: 3, status: 'playing' });
    expect(v.playing?.name).toBe('KEXP 90.3');
    expect(audio.log).toHaveLength(played); // the sound never stopped
  });

  it('keeps a house switch that is under way with its station', async () => {
    const slow = later<Result<never>>();
    const { store, change, actions } = open({ play: () => slow.promise });
    await actions.refresh();
    const pressed = actions.play(2);
    expect(store.getSnapshot().stations.find((s) => s.tuning)?.name).toBe('KEXP 90.3');
    change();
    await actions.refresh();
    expect(store.getSnapshot().stations.find((s) => s.tuning)?.name).toBe('KEXP 90.3');
    slow.settle(down());
    await pressed;
  });

  it('looks again when the guide is of another lineup than its own', async () => {
    const row = (name: string, i: number) => ({
      slot: i + 1,
      name,
      state: 'ok',
      scraped: false,
      shows: [],
    });
    const { store, change, actions } = open({
      guide: async () => ({ ok: true, data: { now: 1, ready: true, stations: NEW.map(row) } }),
    });
    await actions.refresh();
    change(); // on the server: the page has not looked since
    await actions.loadGuide();
    await vi.waitFor(() => expect(store.getSnapshot().stations.map((s) => s.name)).toEqual(NEW));
    await vi.waitFor(() =>
      expect(store.getSnapshot().guide.data?.stations.map((s) => s.name)).toEqual(NEW),
    );
  });

  it('stops a station that has left, and says so', async () => {
    const { store, audio, change, actions } = open({}, { site: true });
    await actions.refresh();
    await actions.play(3);
    audio.emit('playing');
    change();
    await actions.refresh();
    const v = store.getSnapshot();
    expect(v.phone).toMatchObject({ slot: null, status: 'stopped' });
    expect(v.playing).toBeNull();
    expect(v.toast?.message).toBe('The Current has left On Air');
  });

  it('shows no old songs under a new key, not even an answer that was on its way', async () => {
    const slow = later<Result<HistoryAnswer>>();
    const queue = [Promise.resolve(past(2, 'KEXP 90.3')), slow.promise];
    const { store, change, actions } = open({
      history: () => queue.shift() as Promise<Result<HistoryAnswer>>,
    });
    await actions.refresh();
    await actions.loadHistory(2);
    expect(store.getSnapshot().history[2]?.data?.name).toBe('KEXP 90.3');
    const asked = actions.loadHistory(2);
    change();
    await actions.refresh();
    expect(store.getSnapshot().history).toEqual({});
    slow.settle(past(2, 'KEXP 90.3'));
    await asked;
    expect(store.getSnapshot().history).toEqual({});
  });

  it('looks again when the server answers for another station than the key it was asked for', async () => {
    const { store, change, actions } = open();
    await actions.refresh();
    change();
    await actions.loadHistory(2);
    expect(store.getSnapshot().history[2]?.data?.name).not.toBe('WXPN 88.5');
    await vi.waitFor(() => expect(store.getSnapshot().stations.map((s) => s.name)).toEqual(NEW));
  });

  it('asks for the programme guide again, if the page had it', async () => {
    let asked = 0;
    const { store, change, actions } = open({
      guide: async () => {
        asked++;
        return { ok: true, data: { now: BASE_NOW, ready: true, stations: [] } };
      },
    });
    await actions.refresh();
    await actions.loadGuide();
    await actions.refresh();
    expect(asked).toBe(1);
    change();
    await actions.refresh();
    await vi.waitFor(() => expect(asked).toBe(2));
    expect(store.getSnapshot().guide.data?.ready).toBe(true);
  });
});

describe('a cancelled house switch stays cancelled', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  function pressThenStop(playResult: Result<{ ok: boolean; noop?: boolean; warnings: string[] }>) {
    let release: () => void = () => {};
    let nowCalls = 0;
    const client = fakeClient({
      now: async () => {
        nowCalls++;
        return { ok: true, data: fixedNow() };
      },
      play: () =>
        new Promise((resolve) => {
          release = () => resolve(playResult);
        }),
      stop: async () => ({ ok: true, data: { ok: true } }),
    });
    const store = createStoreOn(client, { poll: false });
    return { store, release: () => release(), nowCalls: () => nowCalls };
  }

  it('shows no error and schedules no extra looks when Stop arrives first', async () => {
    const t = pressThenStop({
      ok: false,
      error: { kind: 'http', message: 'Cancelled by Stop', status: 502 },
    });
    await vi.advanceTimersByTimeAsync(0);
    const press = t.store.getSnapshot().actions.play(3);
    await vi.advanceTimersByTimeAsync(0);
    await t.store.getSnapshot().actions.stop();
    const looksAfterStop = t.nowCalls();
    t.release();
    await press;
    expect(t.store.getSnapshot().toast).toBeNull();
    // Only Stop's own looks (now, then 2.5 s later): none from the press, not even at 9 s.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.nowCalls()).toBe(looksAfterStop + 1);
  });

  it('does not warn about streamers that would not join once it was cancelled', async () => {
    const t = pressThenStop({
      ok: true,
      data: { ok: true, noop: false, warnings: ['Kitchen did not join'] },
    });
    await vi.advanceTimersByTimeAsync(0);
    const press = t.store.getSnapshot().actions.play(3);
    await vi.advanceTimersByTimeAsync(0);
    await t.store.getSnapshot().actions.stop();
    t.release();
    await press;
    expect(t.store.getSnapshot().toast).toBeNull();
  });

  it('still follows up a switch nobody cancelled', async () => {
    const t = pressThenStop({
      ok: true,
      data: { ok: true, noop: false, warnings: ['Kitchen did not join'] },
    });
    await vi.advanceTimersByTimeAsync(0);
    const before = t.nowCalls();
    const press = t.store.getSnapshot().actions.play(3);
    await vi.advanceTimersByTimeAsync(0);
    t.release();
    await press;
    expect(t.store.getSnapshot().toast?.message).toBe('Playing, but: Kitchen did not join');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.nowCalls()).toBe(before + 3);
  });
});

// ---- helpers for the tests above ----

function down(): Result<never> {
  return { ok: false, error: { kind: 'network', message: 'Dashboard server not reachable' } };
}

function fixedNow(): NowAnswer {
  return createSampleStore({ set: 'house', clock }).server.seed().now;
}

/** A client whose every call answers "fine" with the house, unless a test says otherwise. */
function fakeClient(over: Partial<Client> = {}): Client {
  const sampleOf = createSampleStore({ set: 'house', clock });
  const real = {
    now: async () => ({ ok: true, data: sampleOf.server.seed().now }) as Result<NowAnswer>,
    history: async () => down(),
    guide: async () => down(),
    saved: async () => ({ ok: true, data: sampleOf.server.seed().saved }) as Result<never>,
    status: async () => down(),
    version: async () => down(),
    play: async () => down(),
    stop: async () => down(),
    save: async () => down(),
    share: async () => down(),
    syncSaved: async () => down(),
    applyPresets: async () => down(),
  };
  return { ...real, ...over } as unknown as Client;
}

function createStoreOn(
  client: Client,
  more: Partial<Parameters<typeof createStore>[0]> = {},
): Store {
  const store = createStore({
    client,
    audio: createSampleAudio(),
    storage: null,
    poll: true,
    clock,
    ...more,
  });
  made.push(store);
  store.subscribe(() => {});
  return store;
}

function sampleSeed() {
  return createSampleStore({ set: 'house', clock }).server.seed();
}
