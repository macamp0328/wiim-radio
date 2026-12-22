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
import Player, { PlayerSwitch } from './index';

const made: Store[] = [];
afterEach(() => {
  for (const s of made.splice(0)) s.destroy();
  vi.unstubAllGlobals();
});

/** A store on a sample set with a pretend speaker and a pretend place to remember the mode. */
function setup(
  set: SampleSetName,
  {
    start = 'play',
    kept = new Map<string, string>(),
  }: { start?: 'play' | 'hold' | 'fail'; kept?: Map<string, string> } = {},
) {
  const server = createSampleServer({ set, clock: () => BASE_NOW });
  const audio: SampleAudio = createSampleAudio({ start });
  const store = createStore({
    client: createClient({ fetch: server.fetch }),
    audio,
    storage: {
      getItem: (k) => kept.get(k) ?? null,
      setItem: (k, v) => void kept.set(k, v),
    },
    poll: false,
    clock: () => BASE_NOW,
    seed: server.seed(),
    // The sample set says where it starts, unless the device remembers a choice.
    ...(kept.has('mode')
      ? {}
      : { initial: { mode: server.state.mode, phone: server.state.phone } }),
  });
  made.push(store);
  const view = () => store.getSnapshot();
  const ui = (children: React.ReactNode) => <OnAirProvider store={store}>{children}</OnAirProvider>;
  return { store, audio, kept, view, ui };
}

const slotOf = (s: { view(): { stations: { slot: number; name: string }[] } }, name: string) => {
  const found = s.view().stations.find((x) => x.name.startsWith(name));
  if (!found) throw new Error(`no ${name}`);
  return found.slot;
};

describe('the switch', () => {
  it('keeps its room before the first answer, out of reach', () => {
    const store = createStore({
      client: createClient({ fetch: () => new Promise(() => {}) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    made.push(store);
    const { container } = render(
      <OnAirProvider store={store}>
        <PlayerSwitch />
      </OnAirProvider>,
    );
    expect(container.querySelector('.player-switch')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /House/ })).toBeNull();
  });

  it('shows House chosen in the house, and This phone when the page starts there', () => {
    const h = setup('house');
    const { unmount } = render(h.ui(<PlayerSwitch />));
    expect(screen.getByRole('button', { name: /house/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /this phone/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    unmount();
    const p = setup('phone');
    render(p.ui(<PlayerSwitch />));
    expect(screen.getByRole('button', { name: /this phone/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('switches on a tap and remembers the choice on the device', () => {
    const kept = new Map<string, string>();
    const h = setup('house', { kept });
    render(h.ui(<PlayerSwitch />));
    fireEvent.click(screen.getByRole('button', { name: /this phone/i }));
    expect(h.view().mode).toBe('phone');
    expect(kept.get('mode')).toBe('device'); // the key today's page uses, so both agree
    expect(screen.getByRole('button', { name: /this phone/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /house/i }));
    expect(kept.get('mode')).toBe('house');
  });

  it('comes back on the remembered side when the page is opened again', () => {
    const kept = new Map([['mode', 'device']]);
    const h = setup('house', { kept });
    render(h.ui(<PlayerSwitch />));
    expect(screen.getByRole('button', { name: /this phone/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /^house/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('lights the lamp of the side that is playing', () => {
    const h = setup('phone');
    render(h.ui(<PlayerSwitch />));
    expect(screen.getByRole('button', { name: /this phone, playing/i })).toHaveAttribute(
      'data-live',
      'true',
    );
    expect(screen.getByRole('button', { name: /^house$/i })).not.toHaveAttribute('data-live');
    const house = setup('house');
    render(house.ui(<PlayerSwitch />));
    expect(screen.getByRole('button', { name: /^house, playing/i })).toHaveAttribute(
      'data-live',
      'true',
    );
  });

  it('is not drawn away from the house, where only This phone exists', () => {
    const h = setup('hosted');
    const { container } = render(h.ui(<PlayerSwitch />));
    expect(container).toBeEmptyDOMElement();
    h.view().actions.setMode('house'); // ignored: there is no house
    expect(h.view().mode).toBe('phone');
  });

  it('playing on the phone never touches the house, and the reverse', async () => {
    const h = setup('house');
    h.view().actions.setMode('phone');
    await h.view().actions.play(slotOf(h, 'KEXP'));
    expect(h.audio.log).toEqual([expect.stringMatching(/^play /)]);
    expect(h.view().phoneLive).toBe(true);
    // the house kept what it had
    expect(h.view().houseLive).toBe(true);
  });
});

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

  it('shows a plain message and a way to try again when the stream fails', async () => {
    const h = setup('hosted', { start: 'fail' });
    render(h.ui(<Player />));
    expect(screen.queryByRole('button')).toBeNull(); // nothing to see while all is well
    const kexp = slotOf(h, 'KEXP');
    await act(async () => {
      await h.view().actions.play(kexp);
    });
    expect(h.view().phone).toEqual({ slot: kexp, status: 'error' });
    expect(h.view().toast?.message).toMatch(/could not start KEXP/i);
    const retry = await screen.findByRole('button', { name: /try .*again/i });
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(h.audio.log.filter((l) => l.startsWith('play '))).toHaveLength(2);
  });

  it('a dropped stream is shown as failed, and Try again appears', async () => {
    const h = setup('hosted');
    render(h.ui(<Player />));
    await act(async () => {
      await h.view().actions.play(slotOf(h, 'KEXP'));
    });
    act(() => h.audio.emit('error'));
    expect(await screen.findByRole('button', { name: /try .*again/i })).toBeInTheDocument();
    expect(h.view().toast?.message).toMatch(/could not play stream/i);
  });

  it('the PHONE key tries again too while the phone has failed', async () => {
    const h = setup('phone', { start: 'fail' });
    render(h.ui(<PlayerSwitch />));
    const kexp = slotOf(h, 'KEXP');
    await act(async () => {
      h.audio.emit('error');
    });
    expect(h.view().phone).toEqual({ slot: kexp, status: 'error' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    });
    expect(h.audio.log.filter((l) => l.startsWith('play '))).toHaveLength(1);
  });
});

describe('the Media Session', () => {
  const session = () => {
    const handlers = new Map<string, (() => void) | null>();
    const s = {
      metadata: null as unknown,
      playbackState: 'none',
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
      artist: kexp?.artist,
      album: kexp?.name,
    });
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
  });

  it('Stop and Pause on the lock screen stop the phone, and Play starts the last station again', async () => {
    const { handlers } = session();
    const h = setup('phone');
    render(h.ui(<Player />));
    const kexp = slotOf(h, 'KEXP');
    expect(h.view().phone.slot).toBe(kexp);
    await act(async () => {
      handlers.get('pause')?.();
    });
    expect(h.view().phone.slot).toBeNull();
    await act(async () => {
      handlers.get('play')?.();
    });
    expect(h.view().phone.slot).toBe(kexp);
    await act(async () => {
      handlers.get('stop')?.();
    });
    expect(h.view().phone.status).toBe('stopped');
  });

  it('does not take the lock screen controls while House is the target', () => {
    const { handlers } = session();
    const h = setup('house');
    render(h.ui(<Player />));
    expect(handlers.size).toBe(0);
    act(() => h.view().actions.setMode('phone'));
    expect(handlers.get('play')).toEqual(expect.any(Function));
    act(() => h.view().actions.setMode('house'));
    expect(handlers.get('play')).toBeNull();
  });

  it('copes with a browser that has no Media Session', () => {
    vi.stubGlobal('navigator', { ...navigator, mediaSession: undefined });
    delete (navigator as { mediaSession?: unknown }).mediaSession;
    const h = setup('phone');
    expect(() => render(h.ui(<Player />))).not.toThrow();
  });
});

describe('what it asks of the browser audio element', () => {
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
