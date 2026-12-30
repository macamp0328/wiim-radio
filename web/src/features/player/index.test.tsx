import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBrowserAudio,
  createClient,
  createSampleAudio,
  createSampleServer,
  createStore,
  OnAirProvider,
  type SampleAudio,
  type SampleSetName,
  type Store,
} from '../../api';
import { BASE_NOW } from '../../api/fixtures/sets';
import { RETRY_MS } from '../../api/store';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { ANTENNA_JOKES } from './antenna';
import Player, { SINK_MS } from './index';
import { mediaFields } from './mediaSession';
import { look } from './picture';

const made: Store[] = [];
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A store on a sample set with a pretend speaker. */
function setup(set: SampleSetName, { start = 'play' }: { start?: 'play' | 'hold' | 'fail' } = {}) {
  const server = createSampleServer({ set, clock: () => BASE_NOW });
  const audio: SampleAudio = createSampleAudio({ start });
  const store = createStore({
    client: createClient({ fetch: server.fetch }),
    audio,
    storage: null,
    poll: false,
    clock: () => BASE_NOW,
    seed: server.seed(),
    phone: server.state.phone,
  });
  made.push(store);
  const view = () => store.getSnapshot();
  const ui = (children: React.ReactNode) => <OnAirProvider store={store}>{children}</OnAirProvider>;
  return { store, server, audio, view, ui };
}

const slotOf = (s: { view(): { stations: { slot: number; name: string }[] } }, name: string) => {
  const found = s.view().stations.find((x) => x.name.startsWith(name));
  if (!found) throw new Error(`no ${name}`);
  return found.slot;
};

/** It plays, then drops, and the first try to get it back fails too. Needs fake timers. */
async function dropTwice(h: ReturnType<typeof setup>, slot: number) {
  await act(async () => {
    await h.view().actions.play(slot);
  });
  act(() => h.audio.emit('playing'));
  act(() => h.audio.emit('error'));
  await act(() => vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0));
  act(() => h.audio.emit('error'));
}

describe('the phone audio states', () => {
  it('loads, then plays, then stops', async () => {
    const h = setup('hosted', { start: 'hold' });
    const kexp = slotOf(h, 'KEXP');
    await h.view().actions.play(kexp);
    expect(h.view().phone).toEqual({ slot: kexp, status: 'loading' });
    act(() => h.audio.emit('playing'));
    expect(h.view().phone.status).toBe('playing');
    await h.view().actions.stop();
    expect(h.view().phone).toEqual({ slot: null, status: 'stopped' });
    expect(h.audio.log.at(-1)).toBe('stop');
  });

  it('connects straight to the stations own stream address', async () => {
    const h = setup('hosted');
    const kexp = h.view().stations.find((s) => s.name.startsWith('KEXP'));
    await h.view().actions.play(kexp?.slot ?? 0);
    expect(h.audio.log).toEqual([`play ${kexp?.url}`]);
  });

  it('offers Try again, without a joke, when the browser will not start it', async () => {
    const h = setup('hosted', { start: 'fail' });
    render(h.ui(<Player />));
    expect(screen.queryByRole('button')).toBeNull(); // nothing to see while all is well
    const kexp = slotOf(h, 'KEXP');
    await act(async () => {
      await h.view().actions.play(kexp);
    });
    expect(h.view().phone).toEqual({ slot: kexp, status: 'error' });
    expect(screen.getByRole('heading', { name: 'It would not start' })).toBeInTheDocument();
    for (const joke of ANTENNA_JOKES) expect(screen.queryByText(joke)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try .*again/i }));
    });
    expect(h.audio.log.filter((l) => l.startsWith('play '))).toHaveLength(2);
  });

  it('tells an antenna joke when the signal is gone, another one the next time', async () => {
    vi.useFakeTimers();
    const h = setup('hosted', { start: 'hold' });
    render(h.ui(<Player />));
    const jokes = () => ANTENNA_JOKES.filter((j) => screen.queryByText(j));
    const lose = async () => {
      await dropTwice(h, slotOf(h, 'KEXP'));
      expect(
        screen.getByRole('heading', { name: 'Signal lost. Trying again' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /try .*again/i })).toBeInTheDocument();
      const [joke, ...others] = jokes();
      expect(others).toHaveLength(0);
      await act(async () => {
        await h.view().actions.stop();
      });
      await act(() => vi.advanceTimersByTimeAsync(SINK_MS * 2)); // it sinks back first
      expect(screen.queryByRole('button')).toBeNull();
      return joke;
    };
    const first = await lose();
    const second = await lose();
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
  });

  it.each([
    ['a web-only channel', false],
    ['a station an older server says nothing about', undefined],
  ])('tells no antenna joke for %s', async (_, signal) => {
    vi.useFakeTimers();
    const h = setup('hosted', { start: 'hold' });
    // On the server, since the page asks it again while the station is being got back.
    const station = h.server.state.now.stations.find((s) => s.name.includes('KEXP'));
    if (!station?.look) throw new Error('no KEXP');
    if (signal === undefined) delete station.look.signal;
    else station.look.signal = signal;
    await act(() => h.view().actions.refresh());
    render(h.ui(<Player />));
    await dropTwice(h, station.slot);
    expect(screen.getByRole('button', { name: /try .*again/i })).toBeInTheDocument();
    for (const joke of ANTENNA_JOKES) expect(screen.queryByText(joke)).toBeNull();
  });

  it('leaves Play to the strip while paused: the layer draws nothing', () => {
    const h = setup('phone');
    const { container } = render(h.ui(<Player />));
    act(() => h.view().actions.pausePhone());
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the Media Session', () => {
  const session = () => {
    const handlers = new Map<string, (() => void) | null>();
    const s = {
      metadata: null as unknown,
      playbackState: 'none',
      setPositionState: vi.fn(),
      setActionHandler: vi.fn(
        (name: string, fn: (() => void) | null) => void handlers.set(name, fn),
      ),
    };
    vi.stubGlobal('navigator', { ...navigator, mediaSession: s });
    return { s, handlers };
  };
  beforeEach(() => {
    vi.stubGlobal(
      'MediaMetadata',
      class {
        constructor(init: object) {
          Object.assign(this, init);
        }
      },
    );
  });

  it('puts the station, song, artist and artwork on the lock screen', async () => {
    const { s } = session();
    const h = setup('hosted');
    render(h.ui(<Player />));
    await act(async () => {
      await h.view().actions.play(slotOf(h, 'KEXP'));
    });
    const kexp = h.view().stations.find((x) => x.name.startsWith('KEXP'));
    await waitFor(() => expect(s.playbackState).toBe('playing'));
    expect(s.metadata).toMatchObject({
      title: kexp?.title,
      artist: `${kexp?.artist} · ${kexp?.name} · On Air`,
      album: `${kexp?.name} · On Air`,
    });
    expect(s.setPositionState).toHaveBeenLastCalledWith({ duration: Number.POSITIVE_INFINITY });
    // Never an empty picture: the app's own until the cover or the logo has been seen.
    expect((s.metadata as { artwork: unknown[] }).artwork).toEqual([
      expect.objectContaining({ src: expect.stringContaining('icon-512.png') }),
    ]);
  });

  it('says the station and On Air when there is no song', () => {
    expect(
      mediaFields({ name: 'WUNC 91.5', city: 'Chapel Hill', title: 'On Point', kind: 'programme' }),
    ).toMatchObject({ title: 'WUNC 91.5', artist: 'On Point · On Air' });
    expect(mediaFields({ name: 'KEXP 90.3', city: 'Seattle' })).toMatchObject({
      title: 'KEXP 90.3',
      artist: 'Seattle · On Air',
    });
  });

  it('takes a picture only when it loads and is big enough', async () => {
    const sizes: Record<string, number> = { 'https://x.test/good': 600, 'https://x.test/tiny': 32 };
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 0;
        naturalHeight = 0;
        onload = () => {};
        onerror = () => {};
        set src(url: string) {
          this.naturalWidth = this.naturalHeight = sizes[url] ?? 0;
          queueMicrotask(() => (url in sizes ? this.onload() : this.onerror()));
        }
      },
    );
    expect(await look('https://x.test/good')).toEqual({
      src: 'https://x.test/good',
      sizes: '600x600',
    });
    expect(await look('https://x.test/tiny')).toBeNull();
    expect(await look('https://x.test/gone')).toBeNull();
  });

  it('keeps the station, song and picture through a Pause, with Play', async () => {
    const { s, handlers } = session();
    const h = setup('phone');
    render(h.ui(<Player />));
    await waitFor(() => expect(s.metadata).not.toBeNull());
    const before = s.metadata;
    await act(async () => {
      handlers.get('pause')?.();
    });
    expect(s.playbackState).toBe('paused');
    expect(s.metadata).toMatchObject(before as object);
    await act(async () => {
      handlers.get('play')?.();
    });
    expect(s.playbackState).toBe('playing');
  });

  it('clears the lock screen when the phone stops', async () => {
    const { s } = session();
    const h = setup('phone');
    render(h.ui(<Player />));
    await waitFor(() => expect(s.metadata).not.toBeNull());
    await act(async () => {
      await h.view().actions.stop();
    });
    expect(s.metadata).toBeNull();
    expect(s.playbackState).toBe('none');
    expect(s.setPositionState).toHaveBeenLastCalledWith();
  });

  it('Stop on the lock screen takes it off, and Play brings the last station back', async () => {
    const { handlers } = session();
    const h = setup('phone');
    render(h.ui(<Player />));
    const kexp = slotOf(h, 'KEXP');
    await act(async () => {
      handlers.get('stop')?.();
    });
    expect(h.view().phone).toEqual({ slot: null, status: 'stopped' });
    await act(async () => {
      handlers.get('play')?.();
    });
    expect(h.view().phone.slot).toBe(kexp);
  });

  it.each([
    ['moved', 'KEXP 90.3', (slot: number) => slot + 1],
    ['left', undefined, () => null],
  ] as const)(
    'Play after a Stop goes to the same station, or nowhere: it has %s',
    async (what, name, to) => {
      const { handlers } = session();
      const h = setup('hosted');
      render(h.ui(<Player />));
      const was = slotOf(h, 'KEXP');
      await act(async () => {
        await h.view().actions.play(was);
      });
      await act(async () => handlers.get('stop')?.());
      // KEXP changes places with the next key, or its key goes to that station.
      const { now } = h.server.state;
      now.stations = now.stations.flatMap((st) => {
        if (st.slot === was) return what === 'moved' ? [{ ...st, slot: was + 1 }] : [];
        return st.slot === was + 1 ? [{ ...st, slot: was }] : [st];
      });
      await act(() => h.view().actions.refresh());
      await act(async () => handlers.get('play')?.());
      expect(h.view().phone.slot).toBe(to(was));
      expect(h.view().playing?.name).toBe(name);
    },
  );

  it("does not take the lock screen controls on the Mac's page", () => {
    const { handlers } = session();
    const h = setup('house');
    render(h.ui(<Player />));
    expect(handlers.size).toBe(0);
  });

  it('copes with a browser that has no Media Session', () => {
    vi.stubGlobal('navigator', { ...navigator, mediaSession: undefined });
    delete (navigator as { mediaSession?: unknown }).mediaSession;
    const h = setup('phone');
    expect(() => render(h.ui(<Player />))).not.toThrow();
  });
});

describe('what it asks of the browser audio element', () => {
  it('does not call the pause of a stream that ended a pause', async () => {
    const heard = new Map<string, () => void>();
    const element = {
      preload: '',
      paused: true,
      ended: true,
      addEventListener: (type: string, fn: () => void) => void heard.set(type, fn),
      getAttribute: () => 'https://example.test/stream',
      load() {},
      play: () => Promise.resolve(),
    };
    // `new` on a function that returns an object gives that object.
    const speaker = function pretend() {
      return element;
    };
    vi.stubGlobal('Audio', speaker);
    const audio = createBrowserAudio();
    const events: string[] = [];
    audio.subscribe((e) => events.push(e));
    await audio.play('https://example.test/stream');
    heard.get('pause')?.();
    heard.get('ended')?.();
    expect(events).toEqual(['ended']);
    element.ended = false;
    heard.get('pause')?.();
    expect(events).toEqual(['ended', 'paused']);
  });

  it('listens for playing, waiting, error, pause and ended, and never for stalled', async () => {
    const heard: string[] = [];
    vi.stubGlobal(
      'Audio',
      class {
        preload = '';
        paused = true;
        addEventListener(type: string) {
          heard.push(type);
        }
        setAttribute() {}
        getAttribute() {
          return null;
        }
        removeAttribute() {}
        load() {}
        pause() {}
        play() {
          return Promise.resolve();
        }
      },
    );
    await createBrowserAudio().play('https://example.test/stream');
    expect(heard.sort()).toEqual(['ended', 'error', 'pause', 'playing', 'waiting']);
    expect(heard).not.toContain('stalled');
  });
});

describe('on a computer', () => {
  afterEach(unstubMedia);

  it('calls it this device, never this phone', async () => {
    stubMedia({ '(pointer: fine)': true });
    const s = setup('hosted', { start: 'fail' });
    render(s.ui(<Player />));
    await act(async () => {
      await s.view().actions.play(slotOf(s, 'KEXP'));
    });
    expect(screen.getByRole('button', { name: /on this device$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /phone/i })).toBeNull();
  });
});

describe('a station that does not reach the listener (#307)', () => {
  const PLACE = /likely your location or your VPN/;
  const VPN = /Just turned on a VPN/;

  /** The hosted page with a stream that never starts by itself, at home or known to be abroad. */
  async function tuned(abroad: boolean) {
    const h = setup('hosted', { start: 'hold' });
    h.server.state.now.abroad = abroad;
    await act(() => h.view().actions.refresh());
    expect(h.view().abroad).toBe(abroad);
    render(h.ui(<Player />));
    await act(async () => {
      await h.view().actions.play(slotOf(h, 'KEXP'));
    });
    return h;
  }

  const noJokes = () => {
    for (const joke of ANTENNA_JOKES) expect(screen.queryByText(joke)).toBeNull();
  };

  it.each([
    ['at home', false],
    ['abroad', true],
  ])('says %s that it is likely the place or a VPN, and offers another try', async (_, abroad) => {
    const h = await tuned(abroad);
    act(() => h.audio.emit('error'));
    expect(screen.getByRole('heading', { name: 'Not reaching you' })).toBeInTheDocument();
    expect(screen.getByText(PLACE)).toBeInTheDocument();
    expect(screen.queryByText(VPN)).toBeNull();
    expect(screen.getByRole('button').textContent).toBe('Try again');
    noJokes();
  });

  it('keeps its words while it is tried again', async () => {
    const h = await tuned(false);
    act(() => h.audio.emit('error'));
    fireEvent.click(screen.getByRole('button'));
    expect(h.view().phone.status).toBe('loading');
    expect(screen.getByText('Not reaching you')).toBeInTheDocument();
    expect(screen.queryByText(/Signal lost/)).toBeNull();
  });

  it.each([
    ['at home', false],
    ['abroad', true],
  ])('asks %s about a VPN once a station that had played is given up', async (_, abroad) => {
    vi.useFakeTimers();
    const h = await tuned(abroad);
    act(() => h.audio.emit('playing'));
    act(() => h.audio.emit('error'));
    await act(() => vi.advanceTimersByTimeAsync(RETRY_MS[0] ?? 0));
    act(() => h.audio.emit('error'));
    expect(screen.getByText('Signal lost. Trying again')).toBeInTheDocument();
    expect(screen.queryByText(VPN)).toBeNull();
    // It is tried again and again, and then given up.
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
    expect(screen.getByRole('heading', { name: 'Signal lost' })).toBeInTheDocument();
    expect(screen.getByText(VPN)).toBeInTheDocument();
    expect(screen.queryByText(PLACE)).toBeNull();
    noJokes();
  });

  it.each([
    ['had played', true],
    ['never sounded', false],
  ])(
    'blames neither for one that %s and was given up offline, nor once back online',
    async (_, played) => {
      vi.useFakeTimers();
      const h = await tuned(false);
      if (played) act(() => h.audio.emit('playing'));
      vi.stubGlobal('navigator', { onLine: false });
      act(() => h.audio.emit('error'));
      await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
      const neither = () => {
        expect(h.view().phone.status).toBe('error');
        expect(screen.getByRole('heading', { name: 'Signal lost' })).toBeInTheDocument();
        expect(screen.queryByText(PLACE)).toBeNull();
        expect(screen.queryByText(VPN)).toBeNull();
      };
      neither();
      vi.stubGlobal('navigator', { onLine: true });
      await act(() => h.view().actions.refresh()); // the page is drawn again
      neither();
    },
  );
});
