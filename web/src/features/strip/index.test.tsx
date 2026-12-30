import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  OnAirProvider,
  OnAirSample,
  type SampleSetName,
  type Station,
  sampleSet,
} from '../../api';
import { TUNE_MIN_MS } from '../tuning';
import Strip from './index';
import { announcement, footLine, mmss, noSpeakers } from './words';

function strip(set: SampleSetName, node: ReactNode = <Strip />) {
  return render(<OnAirSample set={set}>{node}</OnAirSample>);
}

const SONG = '1994 - Boom Bap';
const ARTIST = 'Wyclef Jean';
const region = () => screen.getByRole('region', { name: 'Now playing' });

describe('strip: playing', () => {
  it('says the station, the song, the artist and the quality', () => {
    strip('house');
    const r = region();
    expect(r).toHaveAttribute('data-state', 'playing');
    expect(r).toHaveTextContent('The Current');
    expect(r).toHaveTextContent('Minneapolis');
    expect(r).toHaveTextContent(SONG);
    expect(r).toHaveTextContent(ARTIST);
    expect(r).toHaveTextContent('128k AAC');
  });

  it('has no HOUSE or PHONE tag: each version plays in one place', () => {
    strip('house');
    expect(region().querySelector('.strip-where')).toBeNull();
    expect(region()).not.toHaveTextContent(/house|phone/i);
    cleanup();
    strip('phone');
    expect(region()).toHaveTextContent('KEXP');
    expect(region().querySelector('.strip-where')).toBeNull();
  });

  it('gives the title and the artist a line each, and never drops the artist', () => {
    const long = [
      ['Cumbia espantamuertos', 'Sonido Gallo Negro'],
      ['It Serves You Right to Suffer (The Avener rework)', 'John Lee Hooker'],
    ] as const;
    for (const [title, artist] of long) {
      const set = sampleSet('house');
      const st = set.now.stations.find((s) => s.slot === 7);
      if (!st) throw new Error('no slot 7');
      st.title = title;
      st.artist = artist;
      const { unmount } = render(
        <OnAirSample set={set}>
          <Strip />
        </OnAirSample>,
      );
      expect(region().querySelector('.strip-title')).toHaveTextContent(title);
      expect(region().querySelector('.strip-artist')).toHaveTextContent(artist);
      expect(region().querySelector('.strip-title')).not.toContainElement(
        region().querySelector('.strip-artist'),
      );
      unmount();
    }
  });

  it('keeps an artist line for a programme or a feed with no artist, so the height holds', () => {
    const set = sampleSet('house');
    for (const d of set.now.devices ?? []) if (d.leader) d.slot = 15;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(region().querySelector('.strip-artist')).toBeEmptyDOMElement();
  });
});

// The local NPR station (#38): its key says whose it is, and the strip says where it is.
describe('strip: the local station', () => {
  it('names its own city beside it, and the state on the artist line', () => {
    const set = sampleSet('house');
    const st = set.now.stations.find((s) => s.slot === 7);
    if (!st) throw new Error('no slot 7');
    Object.assign(st, { slot: 99, city: 'NPR for Colorado', artist: 'Denver', kind: 'programme' });
    for (const device of set.now.devices ?? []) if (device.slot === 7) device.slot = 99;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(region().querySelector('.strip-city')).toHaveTextContent('Denver');
    expect(region().querySelector('.strip-artist')).toHaveTextContent('NPR for Colorado');
  });
});

describe('strip: the stream', () => {
  it.each([
    ['house', '425k FLAC'],
    ['phone', '320k AAC'],
  ] as const)('names what is really played: %s', (where, said) => {
    const set = sampleSet(where);
    for (const d of set.now.devices ?? []) if (d.leader && where === 'house') d.slot = 16;
    if (where === 'phone') set.phone = { slot: 16, status: 'playing' };
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(document.querySelector('.strip-plate')).toHaveTextContent(said);
  });
});

describe('strip: listener count', () => {
  it('hides the made-up number', () => {
    strip('house');
    expect(region().querySelector('.strip-listeners')).toBeNull();
    expect(screen.queryByLabelText(/listening$/)).toBeNull();
  });

  it('shows a real number, as a bare number, when the server sends one', () => {
    const set = sampleSet('house');
    const st = set.now.stations.find((s) => s.slot === 7);
    if (!st) throw new Error('no slot 7');
    st.listeners = 7;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.getByLabelText('7 listening')).toHaveTextContent(/^7 in$/);
    expect(region()).not.toHaveTextContent('sample');
  });
});

describe('strip: playing, links', () => {
  it('opens Last 10 from the whole strip', () => {
    strip('house');
    expect(screen.getByRole('link', { name: /Open its last 10/ })).toHaveAttribute(
      'href',
      '#/last10',
    );
  });
});

describe('strip: progress by the server clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('measures from the song start on the server clock and moves as time passes', () => {
    // The server's clock is an hour ahead of this phone's: the bar still follows the server.
    const phoneNow = () => Date.now() / 1000;
    vi.setSystemTime(1_800_000_000_000);
    const server = createSampleServer({ set: 'house', clock: phoneNow });
    const seed = server.seed();
    seed.now.now = phoneNow() + 3600;
    seed.now.updated = seed.now.now;
    const st = seed.now.stations.find((s) => s.slot === 7);
    if (!st) throw new Error('no slot 7');
    st.started = seed.now.now - 60;
    st.duration = 240;
    const store = createStore({
      client: createClient({ fetch: server.fetch }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      clock: phoneNow,
      seed,
    });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    const bar = () => screen.getByRole('progressbar', { name: 'Song progress' });
    expect(bar()).toHaveAttribute('aria-valuemax', '240');
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(59);
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeLessThanOrEqual(61);
    expect(region()).toHaveTextContent(/1:0\d \/ 4:00/);
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(89);
    expect(region()).toHaveTextContent(/1:[3]\d \/ 4:00/);
    store.destroy();
  });
});

describe('strip: before the first answer', () => {
  it('claims nothing, and opens at once when a station is playing', async () => {
    const server = createSampleServer({ set: 'house' });
    const store = createStore({
      client: createClient({ fetch: server.fetch }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    const before = region();
    expect(before).toHaveAttribute('data-state', 'loading');
    // only the Screensaver key, which claims nothing
    expect(before.textContent).toBe('Screensaver');
    await act(async () => {
      await store.getSnapshot().actions.refresh();
    });
    expect(region()).toHaveAttribute('data-state', 'playing');
    // a new box, so its height has nothing to move from
    expect(region()).not.toBe(before);
    store.destroy();
  });
});

describe('strip: come back to stopped (#297)', () => {
  it('names the station it kept, and plays nothing', async () => {
    const server = createSampleServer({ set: 'hosted' });
    const name = server.seed().now.stations[0]?.name as string;
    const audio = createSampleAudio();
    const store = createStore({
      client: createClient({ fetch: server.fetch }),
      audio,
      storage: {
        getItem: (key: string) => (key === 'last' ? JSON.stringify({ name, as: 'stopped' }) : null),
        setItem: () => {},
      },
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    await act(async () => {
      await store.getSnapshot().actions.refresh();
    });
    expect(region()).toHaveAttribute('data-state', 'stopped');
    expect(region()).toHaveTextContent(`Last: ${name}`);
    expect(audio.log).toEqual([]);
    store.destroy();
  });
});

describe('strip: no timing', () => {
  it('has no bar for a station with no timing, and no empty one either', () => {
    const set = sampleSet('house');
    const st = set.now.stations.find((s) => s.slot === 7);
    if (st) {
      delete st.started;
      delete st.duration;
    }
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region().querySelector('.strip-bar')).toBeNull();
    expect(region()).toHaveTextContent(SONG);
  });

  it('has no bar for a programme, and says its name once on the song line', () => {
    const set = sampleSet('house');
    for (const d of set.now.devices ?? []) if (d.leader) d.slot = 15;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region()).toHaveAttribute('data-state', 'playing');
    expect(region()).toHaveTextContent('WXPN');
  });

  it('draws no bar when the playing row is stale', () => {
    const set = sampleSet('stale');
    const st = set.now.stations.find((s) => s.slot === 7);
    if (st) st.stale = true;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region()).toHaveTextContent('Feed is late');
  });
});

describe('strip: stopped', () => {
  it('folds to one line and says nothing is playing', () => {
    strip('stopped');
    const r = region();
    expect(r).toHaveAttribute('data-state', 'stopped');
    expect(r).toHaveTextContent('Nothing playing');
    expect(screen.queryByRole('progressbar')).toBeNull();
    // nothing to open but the screensaver
    expect(screen.getAllByRole('link')).toEqual([
      screen.getByRole('link', { name: 'Screensaver' }),
    ]);
    expect(r).not.toHaveTextContent('Minneapolis');
  });

  it('opens again when something plays, and folds when it stops', async () => {
    const { store } = createSampleStore({ set: 'stopped' });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    expect(region()).toHaveAttribute('data-state', 'stopped');
    await act(async () => {
      await store.getSnapshot().actions.play(7);
    });
    // The tuning-in motion (#81) holds a switch for at least its shortest.
    await waitFor(() => expect(region()).toHaveAttribute('data-state', 'playing'), {
      timeout: TUNE_MIN_MS + 1000,
    });
    expect(region()).toHaveTextContent('The Current');
    await act(async () => {
      await store.getSnapshot().actions.stop();
    });
    expect(region()).toHaveAttribute('data-state', 'stopped');
    expect(region()).toHaveTextContent('Last: The Current');
    store.destroy();
  });
});

describe('strip: tuning', () => {
  it('shows the station being tuned to and offers the sweep slot', () => {
    strip('switching', <Strip sweep={<b>SWEEP</b>} />);
    const r = region();
    expect(r).toHaveAttribute('data-state', 'tuning');
    expect(r).toHaveTextContent('WYEP');
    expect(r).toHaveTextContent('Tuning in');
    expect(r.querySelector('[data-slot="strip-sweep"]')).toHaveTextContent('SWEEP');
  });

  it('keeps the sweep slot empty when not tuning', () => {
    strip('house', <Strip sweep={<b>SWEEP</b>} />);
    expect(region().querySelector('[data-slot="strip-sweep"]')).toBeEmptyDOMElement();
  });
});

describe('strip: announced once per song', () => {
  it('keeps the same words for a whole song, and changes them for the next', () => {
    const st = { name: 'The Current', title: 'Song A', artist: 'Band', kind: undefined };
    expect(announcement('playing', st)).toBe(announcement('playing', { ...st }));
    expect(announcement('playing', st)).not.toBe(
      announcement('playing', { ...st, title: 'Song B' }),
    );
    expect(announcement('playing', st)).toBe('Now playing Song A by Band on The Current');
  });

  it('leaves tuning and stopping to the ON AIR light, so neither is read twice', () => {
    const st = { name: 'The Current', title: 'Song A', artist: 'Band', kind: undefined };
    expect(announcement('tuning', st)).toBe('');
    expect(announcement('stopped', null)).toBe('');
  });

  it('is a polite status, and does not change as the progress ticks', () => {
    vi.useFakeTimers();
    try {
      strip('house');
      const live = region().querySelector('[aria-live="polite"]');
      if (!live) throw new Error('no live region');
      expect(live).toHaveAttribute('aria-live', 'polite');
      const first = live.textContent;
      expect(first).toContain(SONG);
      act(() => {
        vi.advanceTimersByTime(20_000);
      });
      expect(live.textContent).toBe(first);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('strip: logo', () => {
  it('keeps the drawn mark until the picture has loaded', async () => {
    strip('house');
    const logo = region().querySelector('.strip-logo');
    const img = logo?.querySelector('img');
    if (!logo || !img) throw new Error('no logo');
    expect(logo).toHaveTextContent('TC');
    await act(async () => void fireEvent.load(img));
    expect(logo).not.toHaveTextContent('TC');
    expect(img).toHaveAttribute('data-loaded', 'true');
  });

  it('falls back to the mark when the picture will not load', () => {
    strip('house');
    const logo = region().querySelector('.strip-logo');
    const img = logo?.querySelector('img');
    if (!logo || !img) throw new Error('no logo');
    fireEvent.error(img);
    expect(logo.querySelector('img')).toBeNull();
    expect(logo).toHaveTextContent('TC');
  });
});

describe('strip: words', () => {
  it('formats times', () => {
    expect(mmss(0)).toBe('0:00');
    expect(mmss(127.9)).toBe('2:07');
    expect(mmss(-4)).toBe('0:00');
  });

  it('writes the foot line: the show and when it ends, nothing else', () => {
    const st = sampleSet('house').now.stations.find((s) => s.slot === 7);
    if (!st) throw new Error('no slot 7');
    const base: Station = { ...st, on_now: undefined, up_next: undefined, show: undefined };
    const at = (h: number, m = 0, plusDays = 0) =>
      new Date(2026, 11, 21 + plusDays, h, m).getTime() / 1000;
    const now = at(20, 0);
    const on = (title: string, end: number | undefined, more = {}) => ({
      ...base,
      on_now: { start: at(18), end, title, ...more },
      up_next: { start: end ?? 0, title: 'The Next One', host: 'Somebody' },
    });
    const line = (s: Station) => footLine(s, now, 'en-US');
    expect(line(base)).toBe('');
    expect(line(on('World Cafe', at(21)))).toBe('World Cafe until 9 PM');
    expect(line(on('World Cafe', at(21, 30)))).toBe('World Cafe until 9:30 PM');
    expect(line(on('El Sonido', at(24)))).toBe('El Sonido until midnight');
    expect(line(on('Midday Mix', at(12, 0, 1)))).toBe('Midday Mix until noon');
    // Hosts and the next show are the Guide's.
    expect(line(on('El Sonido with Albina Cabrera', at(22)))).toBe('El Sonido until 10 PM');
    // Unless "with" is in the programme's own name.
    expect(line(on('Travel with Rick Steves', at(21)))).toBe('Travel with Rick Steves until 9 PM');
    expect(line(on('The Middle with Jeremy Hobson', at(21)))).toBe(
      'The Middle with Jeremy Hobson until 9 PM',
    );
    expect(line(on('El Sonido', at(22)))).not.toMatch(/then|Next|Somebody/);
    // The day only when the end is more than 24 hours away.
    expect(line(on('Big Show', at(20, 0, 1)))).toBe('Big Show until 8 PM');
    expect(line(on('Big Show', at(21, 0, 1)))).toMatch(/^Big Show until (Mon|Tue) 9 PM$/);
    // A guessed schedule says so; no end is never made up.
    expect(line(on('World Cafe', at(21), { usual: true }))).toBe('World Cafe usually until 9 PM');
    expect(line(on('World Cafe', undefined))).toBe('World Cafe');
    expect(line(on('World Cafe', at(21), { open: true }))).toBe('World Cafe');
    expect(line(on('World Cafe', undefined, { usual: true }))).toBe('World Cafe');
    // A station that is one programme around the clock has no show to name.
    expect(line(on('KEXP', at(21), { always: true }))).toBe('');
  });
});

describe('strip: no speakers are on', () => {
  function mount(options: Parameters<typeof createSampleStore>[0]) {
    const sample = createSampleStore(options);
    render(
      <OnAirProvider store={sample.store}>
        <Strip />
      </OnAirProvider>,
    );
    return sample;
  }

  it('says so, calmly, in place of "Nothing playing", and offers no other place to play', () => {
    mount({ set: 'no-speakers' });
    const r = region();
    expect(r).toHaveAttribute('data-state', 'quiet');
    expect(r).toHaveTextContent('No speakers are on');
    expect(r).not.toHaveTextContent('Nothing playing');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is announced once', () => {
    mount({ set: 'no-speakers' });
    expect(region().querySelector('[aria-live="polite"]')).toHaveTextContent('No speakers are on');
  });

  it('is not said while the first answer is still loading', () => {
    mount({ set: 'no-speakers', ask: true });
    expect(region()).toHaveAttribute('data-state', 'loading');
    expect(region()).not.toHaveTextContent('No speakers are on');
  });

  it('is not said when the server cannot be reached', async () => {
    const server = createSampleServer({ set: 'no-speakers' });
    const store = createStore({
      client: createClient({ fetch: () => Promise.reject(new Error('offline')) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      seed: server.seed(),
    });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    expect(region()).toHaveAttribute('data-state', 'quiet');
    await act(async () => {
      await store.getSnapshot().actions.refresh();
      await store.getSnapshot().actions.refresh();
    });
    expect(store.getSnapshot().connection).toBe('down');
    expect(region()).toHaveAttribute('data-state', 'stopped');
    expect(region()).not.toHaveTextContent('No speakers are on');
    store.destroy();
  });

  it('is not said on the public site, or while a speaker plays', () => {
    for (const set of ['hosted', 'stopped', 'house', 'switching', 'mini-off', 'phone'] as const) {
      const { store } = createSampleStore({ set });
      expect(noSpeakers(store.getSnapshot()), set).toBe(false);
    }
    expect(noSpeakers(createSampleStore({ set: 'no-speakers' }).store.getSnapshot())).toBe(true);
  });

  it('uses the same fact as the station keys: no key can play', () => {
    const { store } = createSampleStore({ set: 'no-speakers' });
    const o = store.getSnapshot();
    expect(o.stations.every((s) => !s.canPlay)).toBe(true);
    expect(noSpeakers(o)).toBe(true);
  });
});

describe('strip: the logo opens the screensaver', () => {
  const way = () => screen.queryByRole('link', { name: 'Open the screensaver' });

  it('is a link of its own, beside the one into Last 10', () => {
    strip('house');
    expect(way()).toHaveAttribute('href', '#/screensaver');
    // It lies over the logo, which turns under it (CoverBox.tsx).
    expect(way()?.parentElement).toContainElement(
      region().querySelector<HTMLElement>('.strip-logo'),
    );
    expect(screen.getByRole('link', { name: /last 10 songs/ })).toHaveAttribute('href', '#/last10');
  });

  it('is not there when nothing plays, as there is no logo', () => {
    strip('stopped');
    expect(way()).toBeNull();
  });
});

describe('strip: the Screensaver key', () => {
  const key = () => screen.queryByRole('link', { name: 'Screensaver' });

  it.each(['house', 'phone', 'stopped', 'switching', 'no-speakers', 'stale'] as const)(
    'is there by name in the %s set',
    (set) => {
      strip(set);
      expect(key()).toHaveAttribute('href', '#/screensaver');
      expect(region()).toContainElement(key());
    },
  );

  it('keeps a foot to stand in when there is no show to say', () => {
    const set = sampleSet('house');
    for (const st of set.now.stations) {
      delete st.on_now;
      delete st.show;
    }
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(region().querySelector('.strip-foot')).not.toBeNull();
  });

  it('is left out where the page already has one', () => {
    strip('house', <Strip saverKey={false} />);
    expect(key()).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the screensaver' })).toBeInTheDocument();
  });
});

describe('strip: This phone paused', () => {
  function paused(slot = 3, node: ReactNode = <Strip />) {
    const audio = createSampleAudio();
    const set = { ...sampleSet('phone'), phone: { slot, status: 'paused' as const } };
    const { store } = createSampleStore({ set, audio });
    render(<OnAirProvider store={store}>{node}</OnAirProvider>);
    const name = set.now.stations.find((s) => s.slot === slot)?.name ?? '';
    return {
      store,
      audio,
      name,
      play: () => screen.queryByRole('button', { name: `Play ${name} on this phone` }),
    };
  }

  it('has Play where the logo was, says Paused and draws no progress bar', () => {
    const { play } = paused();
    expect(play()).toHaveTextContent('Play');
    expect(region()).toHaveTextContent('Paused');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open the screensaver' })).toBeNull();
    // The rest of the strip stays: Last 10 and the Screensaver key.
    expect(screen.getByRole('link', { name: /open its last 10/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Screensaver' })).toBeInTheDocument();
    expect(region().querySelector('[data-slot="strip-announce"]')).toHaveTextContent(/^Paused on /);
  });

  it('plays the stream again on a tap, and the logo comes back', async () => {
    const { audio, name, play } = paused();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: `Play ${name} on this phone` }));
    });
    expect(audio.log.at(-1)).toMatch(/^play /);
    expect(play()).toBeNull();
    expect(region()).not.toHaveTextContent('Paused');
    expect(screen.getByRole('link', { name: 'Open the screensaver' })).toBeInTheDocument();
  });

  it('hands the keyboard on between Play and the box that takes its place', async () => {
    const { store, name, play } = paused();
    const box = () => screen.getByRole('link', { name: 'Open the screensaver' });
    act(() => play()?.focus());
    await act(async () => play()?.click());
    expect(box()).toHaveFocus();
    act(() => store.getSnapshot().actions.pausePhone()); // from the lock screen
    expect(screen.getByRole('button', { name: `Play ${name} on this phone` })).toHaveFocus();
    // It goes, and nothing takes its place: what comes later is not given a focus nobody had.
    await act(() => store.getSnapshot().actions.stop());
    await act(() => store.getSnapshot().actions.play(3));
    expect(box()).not.toHaveFocus();
  });

  it('takes no focus that was somewhere else', async () => {
    const { store } = paused();
    await act(() => store.getSnapshot().actions.resumePhone());
    expect(document.body).toHaveFocus();
  });

  it.each([
    ['a programme', 5],
    ['a song', 4],
  ])('works the same with %s', (_what, slot) => {
    expect(paused(slot).play()).toBeInTheDocument();
    expect(region()).toHaveTextContent('Paused');
  });

  it('works in the strip on the map, which has no Screensaver key', () => {
    expect(paused(2, <Strip saverKey={false} />).play()).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Screensaver' })).toBeNull();
  });

  it('is not there while the strip shows the house', () => {
    const set = { ...sampleSet('house'), phone: { slot: 3, status: 'paused' as const } };
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('button', { name: /on this phone/i })).toBeNull();
    expect(region()).not.toHaveTextContent('Paused');
  });
});
