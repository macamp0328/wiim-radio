import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  type Fetch,
  OnAirProvider,
  type SampleStoreOptions,
  type Store,
  sampleSet,
} from '../../api';
import bench, { programmeSet, savedSet } from './bench';
import BottomKeys, { SaveButton, ShareButton } from './index';
import { SET_UP_POINTER } from './SaveButton';
import { COPIED_MS, SHARE_SET_UP_POINTER } from './ShareButton';

// ---- helpers ----

function mount(options: SampleStoreOptions = {}, node = <BottomKeys />) {
  const sample = createSampleStore(options);
  render(<OnAirProvider store={sample.store}>{node}</OnAirProvider>);
  return sample;
}

/** A `house` store whose answers to one address are swapped. */
function mountAnswering(path: string, answer: () => Promise<Response>, node = <BottomKeys />) {
  const server = createSampleServer({ set: 'house' });
  const sent: unknown[] = [];
  const fetch: Fetch = (input, init) => {
    if (!input.endsWith(path)) return server.fetch(input, init);
    sent.push(JSON.parse(String(init?.body)));
    return answer();
  };
  const store = createStore({
    client: createClient({ fetch }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
    seed: server.seed(),
  });
  render(<OnAirProvider store={store}>{node}</OnAirProvider>);
  return { store, server, sent };
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

const button = (name: RegExp | string) => screen.getByRole('button', { name });

/** Tap, and let the sample server's answer arrive. */
async function tap(element: Element) {
  await act(async () => {
    fireEvent.click(element);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const said = (store: Store) => store.getSnapshot().toast?.message;
const posts = (calls: string[]) => calls.filter((call) => call.startsWith('POST'));

/** The browser's sharing parts, as this test wants them. jsdom has none of them. */
function browser({
  secure = true,
  share,
  writeText,
  execCommand = () => false,
}: {
  secure?: boolean;
  share?: (data: ShareData) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
  execCommand?: () => boolean;
}) {
  Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true });
  if (share) Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  if (writeText) {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  }
  document.execCommand = vi.fn(execCommand);
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
  Reflect.deleteProperty(window, 'isSecureContext');
  Reflect.deleteProperty(document, 'execCommand');
  vi.useRealTimers();
});

// ---- the row ----

describe('the row of keys', () => {
  it('has Last 10, Save, Share, Guide and Stop, in that order', () => {
    mount();
    const row = document.querySelector('.bottom-keys') as HTMLElement;
    expect([...row.children].map((key) => key.textContent)).toEqual([
      'Last 10',
      'Save',
      'Share',
      'Guide',
      'Stop',
    ]);
    // One icon each, over its word.
    for (const key of row.children) expect(key.querySelectorAll('svg.icon')).toHaveLength(1);
  });

  it('opens Last 10 and the Guide, and sends nothing to do it', () => {
    const { server } = mount();
    expect(screen.getByRole('link', { name: 'Last 10' })).toHaveAttribute('href', '#/last10');
    expect(screen.getByRole('link', { name: 'Guide' })).toHaveAttribute('href', '#/guide');
    expect(posts(server.calls)).toEqual([]);
  });
});

describe('the row of keys on the public site', () => {
  const words = () =>
    [...(document.querySelector('.bottom-keys') as HTMLElement).children].map(
      (key) => key.textContent,
    );

  it('has four keys and no Save: saved songs do not exist there yet', () => {
    mount({ set: 'hosted' });
    expect(words()).toEqual(['Last 10', 'Share', 'Guide', 'Stop']);
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
    expect(document.body.textContent).not.toMatch(/save|later/i);
  });

  it('keeps the same four under the lock and after it, so that none moves', async () => {
    const { store } = mount({ set: 'locked' });
    await act(() => store.getSnapshot().actions.refresh());
    const before = [...(document.querySelector('.bottom-keys') as HTMLElement).children];
    expect(before).toHaveLength(4);
    await act(() => store.getSnapshot().actions.unlock('right'));
    const after = [...(document.querySelector('.bottom-keys') as HTMLElement).children];
    expect(after).toHaveLength(4);
    for (const [i, key] of after.entries()) expect(key).toBe(before[i]);
  });

  it('keeps them four when a login runs out while listening', async () => {
    const server = createSampleServer({ set: 'hosted' });
    let shut = false;
    const store = createStore({
      client: createClient({
        fetch: (input, init) =>
          shut
            ? json({ ok: false, error: 'The password is needed' }, 401)
            : server.fetch(input, init),
      }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <BottomKeys />
      </OnAirProvider>,
    );
    await act(() => store.getSnapshot().actions.refresh());
    const before = words();
    shut = true;
    await act(() => store.getSnapshot().actions.refresh());
    expect(store.getSnapshot().locked).toBe(true);
    expect(words()).toEqual(before);
    expect(words()).toHaveLength(4);
  });

  it('leaves the Mac its five keys at once, before the first answer', () => {
    const store = createStore({
      client: createClient({ fetch: () => new Promise(() => {}) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <BottomKeys />
      </OnAirProvider>,
    );
    expect(words()).toEqual(['Last 10', 'Save', 'Share', 'Guide', 'Stop']);
  });

  it('draws no Save key on a list row either', () => {
    mount({ set: 'hosted' }, <SaveButton size="row" song={{ title: 'T', station: 'S' }} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shares the words and the address, with no pointer to any set-up', async () => {
    const share = vi.fn(async (_: ShareData) => {});
    browser({ share });
    const { store, server } = mount({ set: 'hosted' });
    await act(async () => {
      await store.getSnapshot().actions.play(7);
    });
    await tap(button(/^Share /));
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('heard on The Current. Found with On Air:'),
        url: `${window.location.origin}/`,
      }),
    );
    expect(posts(server.calls)).toEqual([]);
    expect(said(store)).toBeUndefined();
  });
});

// ---- Stop ----

describe('Stop', () => {
  const faded = () => button('Stop').getAttribute('aria-disabled') === 'true';

  it("stops the house from the Mac's page, then fades", async () => {
    const { server, audio } = mount({ set: 'house' });
    expect(faded()).toBe(false);
    await tap(button('Stop'));
    expect(posts(server.calls)).toEqual(['POST /api/stop']);
    expect(audio.log).toEqual([]);
    expect(faded()).toBe(true);
  });

  it('stops only this phone on the public site, then fades', async () => {
    const { server, audio, store } = mount({ set: 'phone' });
    expect(faded()).toBe(false);
    await tap(button('Stop'));
    expect(posts(server.calls)).toEqual([]);
    expect(audio.log).toEqual(['stop']);
    expect(store.getSnapshot().phone.slot).toBeNull();
    expect(faded()).toBe(true);
  });

  it('fades when nothing plays, like Save and Share, and still sends if pressed', async () => {
    const { server } = mount({ set: 'stopped' });
    expect(faded()).toBe(true);
    expect(button('Stop')).not.toHaveAttribute('aria-pressed');
    await tap(button('Stop'));
    expect(posts(server.calls)).toEqual(['POST /api/stop']);
  });

  it('fades when every speaker is off and nothing plays', () => {
    mount({ set: 'no-speakers' });
    expect(faded()).toBe(true);
  });

  describe('stays lit and working whenever there may be sound', () => {
    it('while the house plays', () => {
      mount({ set: 'house' });
      expect(faded()).toBe(false);
    });

    it('while this phone plays', () => {
      mount({ set: 'phone' });
      expect(faded()).toBe(false);
    });

    it('while a station switch is underway', async () => {
      const { server } = mount({ set: 'switching' });
      expect(faded()).toBe(false);
      await tap(button('Stop'));
      expect(posts(server.calls)).toEqual(['POST /api/stop']);
    });

    it('while the house is still starting the stream', () => {
      const set = sampleSet('stopped');
      for (const d of set.now.devices ?? []) if (d.leader) d.state = 'load';
      mount({ set });
      expect(faded()).toBe(false);
    });

    it('while this phone is connecting', async () => {
      const server = createSampleServer({ set: 'hosted' });
      const store = createStore({
        client: createClient({ fetch: server.fetch }),
        audio: createSampleAudio(),
        storage: null,
        poll: false,
        phone: { slot: 3, status: 'loading' },
        seed: server.seed(),
      });
      render(
        <OnAirProvider store={store}>
          <BottomKeys />
        </OnAirProvider>,
      );
      expect(store.getSnapshot().phone.status).toBe('loading');
      expect(faded()).toBe(false);
      store.destroy();
    });

    it('while the first answer has not come', () => {
      mount({ set: 'stopped', ask: true });
      expect(faded()).toBe(false);
    });

    it('while the server is not answering, whatever the page last believed', async () => {
      const server = createSampleServer({ set: 'stopped' });
      const store = createStore({
        client: createClient({ fetch: () => Promise.reject(new Error('offline')) }),
        audio: createSampleAudio(),
        storage: null,
        poll: false,
        seed: server.seed(),
      });
      render(
        <OnAirProvider store={store}>
          <BottomKeys />
        </OnAirProvider>,
      );
      expect(faded()).toBe(true);
      await act(async () => {
        await store.getSnapshot().actions.refresh();
        await store.getSnapshot().actions.refresh();
      });
      expect(store.getSnapshot().connection).toBe('down');
      expect(faded()).toBe(false);
      store.destroy();
    });

    it('while the page is showing an old answer', () => {
      const server = createSampleServer({ set: 'stopped' });
      const seed = server.seed();
      seed.now.age = 600;
      const store = createStore({
        client: createClient({ fetch: server.fetch }),
        audio: createSampleAudio(),
        storage: null,
        poll: false,
        seed,
      });
      render(
        <OnAirProvider store={store}>
          <BottomKeys />
        </OnAirProvider>,
      );
      expect(store.getSnapshot().refreshing).toBe(true);
      expect(faded()).toBe(false);
      store.destroy();
    });

    it('while a Stop is being sent', async () => {
      const server = createSampleServer({ set: 'house' });
      const fetch: Fetch = (input, init) =>
        input.endsWith('/api/stop') ? new Promise<Response>(() => {}) : server.fetch(input, init);
      const store = createStore({
        client: createClient({ fetch }),
        audio: createSampleAudio(),
        storage: null,
        poll: false,
        seed: server.seed(),
      });
      render(
        <OnAirProvider store={store}>
          <BottomKeys />
        </OnAirProvider>,
      );
      fireEvent.click(button('Stop'));
      await act(async () => {
        await Promise.resolve();
      });
      expect(store.getSnapshot().stopping).toBe(true);
      expect(faded()).toBe(false);
      expect(button('Stop')).toHaveAttribute('aria-busy', 'true');
      store.destroy();
    });
  });
});

// ---- Save ----

describe('Save', () => {
  it('saves the song on now, latches SAVED and says so', async () => {
    const { server, store } = mount();
    const { playing } = store.getSnapshot();
    const save = button(`Save ${playing?.title} by ${playing?.artist}`);
    expect(save).toHaveAttribute('aria-pressed', 'false');
    expect(save).toHaveTextContent('Save');
    await tap(save);
    expect(posts(server.calls)).toEqual(['POST /api/save']);
    expect(save).toHaveAccessibleName(`Saved: ${playing?.title} by ${playing?.artist}`);
    expect(save).toHaveAttribute('aria-pressed', 'true');
    expect(save).toHaveTextContent('Saved');
    expect(save).toHaveAttribute('data-tone', 'white');
    expect(said(store)).toBe('Added to "On Air, late evenings" on YouTube Music');
  });

  it('shows a song that is already in the saved list, and says so when pressed', async () => {
    const { store } = mount({ set: savedSet() });
    const save = button(/^Saved:/);
    expect(save).toHaveTextContent('Saved');
    expect(save).toHaveAttribute('aria-pressed', 'true');
    await tap(save);
    expect(said(store)).toBe('Already in "On Air, late evenings"');
    expect(save).toHaveTextContent('Saved');
  });

  it('reads SAVING, with the key down, until the server answers', async () => {
    const { sent } = mountAnswering('/api/save', () => new Promise(() => {}));
    const save = button(/^Save /);
    await tap(save);
    expect(save).toHaveAccessibleName(/^Saving /);
    expect(save).toHaveTextContent('Saving');
    expect(save).toHaveAttribute('aria-busy', 'true');
    expect(save).toHaveAttribute('aria-pressed', 'true');
    await tap(save);
    expect(sent).toHaveLength(1);
  });

  it('springs back and says why when the save fails', async () => {
    const { store } = mountAnswering('/api/save', () => json({ error: 'Disk full' }, 500));
    const save = button(/^Save /);
    await tap(save);
    expect(save).toHaveTextContent('Save');
    expect(save).not.toHaveTextContent('Saved');
    expect(save).toHaveAttribute('aria-pressed', 'false');
    expect(said(store)).toBe('Disk full');
  });

  it('points to YouTube Music set-up when the song could only be kept here', async () => {
    const { store } = mount({ set: 'no-youtube' });
    await tap(button(/^Save /));
    expect(button(/^Saved:/)).toHaveTextContent('Saved');
    expect(said(store)).toBe(SET_UP_POINTER);
    expect(store.getSnapshot().toast?.kind).toBe('warn');
  });
});

// ---- Share ----

describe('Share', () => {
  it('opens the phone share sheet, with the link once and not in the text', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {});
    browser({ share });
    const { server, store } = mount();
    const { playing } = store.getSnapshot();
    await tap(button(`Share ${playing?.title} by ${playing?.artist}`));
    expect(posts(server.calls)).toEqual(['POST /api/share']);
    expect(share).toHaveBeenCalledTimes(1);
    const data = share.mock.calls[0]?.[0] as ShareData;
    expect(data.title).toBe(`${playing?.title} - ${playing?.artist}`);
    expect(data.url).toMatch(/^https:\/\/music\.youtube\.com\/watch\?v=/);
    expect(data.text).toContain(playing?.title);
    expect(data.text).not.toContain('http');
    expect(said(store)).toBeUndefined();
  });

  it('treats a dismissed share sheet as nothing at all', async () => {
    const writeText = vi.fn(async () => {});
    browser({
      share: async () => {
        throw new DOMException('dismissed', 'AbortError');
      },
      writeText,
    });
    const { store } = mount();
    await tap(button(/^Share /));
    expect(writeText).not.toHaveBeenCalled();
    expect(said(store)).toBeUndefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('copies when there is no share sheet, and reads COPIED for a moment', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {});
    browser({ writeText });
    const { store } = mount();
    const share = button(/^Share /);
    await tap(share);
    const text = writeText.mock.calls[0]?.[0] ?? '';
    expect(text.match(/https:/g)).toHaveLength(1);
    expect(said(store)).toBe('Link copied to clipboard');
    expect(share).toHaveTextContent('Copied');
    act(() => {
      vi.advanceTimersByTime(COPIED_MS);
    });
    expect(share).toHaveTextContent('Share');
  });

  it('does not offer a share sheet on a plain http page', async () => {
    const share = vi.fn(async () => {});
    const execCommand = vi.fn(() => true);
    browser({ secure: false, share, execCommand });
    const { store } = mount();
    await tap(button(/^Share /));
    expect(share).not.toHaveBeenCalled();
    expect(said(store)).toBe('Link copied to clipboard');
  });

  it('shows the message to copy by hand when nothing else can', async () => {
    browser({ secure: false });
    const { store } = mount();
    const { playing } = store.getSnapshot();
    await tap(button(/^Share /));
    const box = screen.getByRole('dialog', { name: 'Share link' });
    const area = within(box).getByRole('textbox', { name: 'Share message' });
    expect((area as HTMLTextAreaElement).value).toContain(playing?.title);
    expect((area as HTMLTextAreaElement).value.match(/https:/g)).toHaveLength(1);
    expect(area).toHaveFocus();

    // Copy tries again from this fresh tap, and leaves the box up if it still cannot.
    await tap(within(box).getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    document.execCommand = vi.fn(() => true);
    await tap(within(box).getByRole('button', { name: 'Copy' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(said(store)).toBe('Link copied to clipboard');
  });

  it('closes the box with Close, and keeps Escape from the sheet under it', async () => {
    browser({ secure: false });
    mount();
    await tap(button(/^Share /));
    // What the Sheet does: listen on the document.
    const sheet = vi.fn();
    document.addEventListener('keydown', sheet);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Share message' }), { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Escape' }); // the focus has left the box
    expect(sheet).not.toHaveBeenCalled();
    await tap(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(sheet).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', sheet);
  });

  it('says so, and shares nothing, when the match is uncertain', async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    browser({ share, writeText });
    const error = 'Could not find a confident YouTube match for that song';
    const { store } = mountAnswering('/api/share', () =>
      json({ ok: false, uncertain: true, error }),
    );
    await tap(button(/^Share /));
    expect(said(store)).toBe(error);
    expect(share).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('points to YouTube Music set-up when links are not possible yet', async () => {
    const share = vi.fn(async () => {});
    browser({ share });
    const { store } = mount({ set: 'no-youtube' });
    await tap(button(/^Share /));
    expect(share).not.toHaveBeenCalled();
    expect(said(store)).toBe(SHARE_SET_UP_POINTER);
    // the way there as it is now: the YouTube Music screen is gone (#192)
    expect(SHARE_SET_UP_POINTER).toBe(
      'To share song links, connect YouTube Music: More, then Saved songs.',
    );
  });

  it('keeps the words of any other failure, set up or not', async () => {
    const { store } = mountAnswering(
      '/api/share',
      () => json({ error: 'Disk full' }, 500),
      <ShareButton song={{ station: 'KUTX 98.9', title: 'So What' }} />,
    );
    // as on a house with no YouTube Music search
    const youtube = store.getSnapshot().youtube;
    if (youtube) youtube.has_search = false;
    await tap(button(/^Share /));
    expect(said(store)).toBe('Disk full');
  });

  it('sends one request however often it is tapped', async () => {
    const { sent } = mountAnswering('/api/share', () => new Promise(() => {}));
    const share = button(/^Share /);
    await tap(share);
    await tap(share);
    expect(sent).toHaveLength(1);
    expect(share).toHaveAttribute('aria-busy', 'true');
  });
});

// ---- no song ----

describe('Save and Share with no song', () => {
  it.each([
    ['nothing playing', { set: 'stopped' } as const, 'nothing is playing'],
    ['a programme', { set: programmeSet() }, 'this is a programme, not a song'],
  ])('are unavailable for %s, say why and send nothing', async (_name, options, why) => {
    const { server, store } = mount(options);
    for (const name of [`Save: ${why}`, `Share: ${why}`]) {
      const key = button(name);
      expect(key).toHaveAttribute('aria-disabled', 'true');
      expect(key).not.toHaveAttribute('aria-pressed');
      await tap(key);
    }
    expect(posts(server.calls)).toEqual([]);
    expect(said(store)).toBeUndefined();
  });

  it('are unavailable when the feed has only a note', () => {
    const set = savedSet();
    const on = set.now.stations.find((s) => s.slot === 7);
    Object.assign(on ?? {}, { title: undefined, note: 'Feed unavailable', on_now: undefined });
    mount({ set });
    expect(button('Save: the station has not named a song')).toHaveAttribute('aria-disabled');
  });

  it('are unavailable where the programme stands in for a feed that is down (#539)', () => {
    const set = savedSet();
    const on = set.now.stations.find((s) => s.slot === 7);
    const on_now = { title: 'The Roadhouse', start: 0 };
    Object.assign(on ?? {}, { title: undefined, note: 'Feed unavailable', on_now });
    mount({ set });
    expect(button('Save: this is a programme, not a song')).toHaveAttribute('aria-disabled');
    expect(button('Share: this is a programme, not a song')).toHaveAttribute('aria-disabled');
  });
});

// ---- the rows other screens use ----

describe('row size', () => {
  const entry = { station: 'KUTX 98.9', title: 'Night Bus to Marfa', artist: 'Dolores Vance' };

  it('draws icon keys named by their song, showing what is saved', () => {
    mount(
      {},
      <>
        <SaveButton size="row" song={entry} />
        <ShareButton size="row" song={entry} />
      </>,
    );
    const save = button('Saved: Night Bus to Marfa by Dolores Vance');
    expect(save).toHaveTextContent('');
    expect(save).toHaveAttribute('data-depth', 'flat');
    expect(button('Share Night Bus to Marfa by Dolores Vance')).toHaveTextContent('');
  });

  it('plays the hearts and the arrow for a tap, and not again when the song comes back', async () => {
    browser({ writeText: async () => {} });
    const store = createSampleStore({ set: 'house' }).store;
    const keys = (title: string) => (
      <OnAirProvider store={store}>
        <SaveButton song={{ station: 'KUTX 98.9', title }} />
        <ShareButton song={{ station: 'KUTX 98.9', title }} />
      </OnAirProvider>
    );
    const { container, rerender } = render(keys('So What'));
    const moving = () => container.querySelectorAll('.bk-pop, .bk-puff, .bk-fly').length;
    expect(moving()).toBe(0);
    await tap(button('Save So What'));
    await tap(button('Share So What'));
    expect(moving()).toBe(5);
    rerender(keys('Aquemini'));
    expect(moving()).toBe(0);
    rerender(keys('So What'));
    expect(moving()).toBe(0);
  });

  it('sends the station it was given, else the one the song carries', async () => {
    const { sent } = mountAnswering(
      '/api/save',
      () => json({ ok: true, status: 'added' }),
      <>
        <SaveButton size="row" song={{ station: 'WBGO 88.3', title: 'So What' }} />
        <SaveButton size="row" station="KEXP 90.3" song={{ title: 'Aquemini', album: 'A' }} />
      </>,
    );
    await tap(button('Save So What'));
    await tap(button('Save Aquemini'));
    expect(sent).toEqual([
      { station: 'WBGO 88.3', title: 'So What', artist: '', album: '' },
      { station: 'KEXP 90.3', title: 'Aquemini', artist: '', album: 'A' },
    ]);
  });
});

// ---- the bench ----

describe('the bench page', () => {
  it.each(bench.states.map((s) => [s.name, s] as const))('draws "%s"', (name, state) => {
    render(<div>{state.render()}</div>);
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
    if (name === 'Saving') expect(screen.getByText('Saving')).toBeInTheDocument();
    if (name === 'Already saved') expect(screen.getByText('Saved')).toBeInTheDocument();
    if (name === 'A programme') {
      expect(button('Save: this is a programme, not a song')).toBeInTheDocument();
    }
  });
});
