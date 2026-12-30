import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  OnAirProvider,
  type SampleSet,
  type SampleSetName,
  type SavedSong,
  type Store,
  sampleSet,
} from '../../api';
import { Shell } from '../../shell/Shell';
import { COPIED_MS } from '../bottom-keys/ShareButton';
import Saved from './index';
import { badgeFor, errorWords, savedDay, songLink, syncWords, waitingWords } from './words';

const stores: Store[] = [];

/** The screen on a sample set (by name, or one that was changed), with the sample server's calls. */
function open(set: SampleSetName | SampleSet = 'house') {
  const made = createSampleStore({ set });
  stores.push(made.store);
  const view = render(
    <OnAirProvider store={made.store}>
      <Saved />
    </OnAirProvider>,
  );
  return { ...made, view };
}

/** `house`, but the pretend server answers some requests its own way. */
function openAnswering(
  answer: (method: string, path: string) => Promise<Response> | undefined,
  { seeded = true } = {},
) {
  const server = createSampleServer({ set: 'house' });
  const store = createStore({
    client: createClient({
      fetch: (input, init) => answer(init?.method ?? 'GET', input) ?? server.fetch(input, init),
    }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
    ...(seeded ? { seed: server.seed() } : {}),
  });
  stores.push(store);
  render(
    <OnAirProvider store={store}>
      <Saved />
    </OnAirProvider>,
  );
  return { store, server };
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

/** `house` with its saved songs changed. */
function changed(change: (items: SavedSong[], set: SampleSet) => void): SampleSet {
  const set = sampleSet('house');
  change(set.saved.items, set);
  return set;
}

/** Change what the pretend server says about YouTube Music (it reads `now`, the list echoes it). */
function youtube(set: SampleSet, change: Partial<SampleSet['saved']['youtube']>) {
  const status = { ...set.saved.youtube, ...change };
  set.saved.youtube = status;
  set.now.youtube = status;
}

/** Let the mount's own reload finish, so nothing lands after the test. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 0)));

const rows = () => screen.getAllByRole('listitem');
const row = (title: string) => {
  const found = rows().find((r) => within(r).queryByText(title));
  if (!found) throw new Error(`no row for ${title}`);
  return found;
};
const panel = () => screen.getByRole('region', { name: 'YouTube Music' });
/** The panel's line about the sync, which a screen reader is told of. */
const said = () => panel().querySelector('[aria-live="polite"]') as HTMLElement;
const syncKey = () => within(panel()).getByRole('button', { name: /Sync|synced/i });

afterEach(() => {
  for (const s of stores.splice(0)) s.destroy();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('saved: the rows', () => {
  it('shows each song with its artist, station, day and badge', async () => {
    open();
    await settle();
    expect(rows()).toHaveLength(3);
    const newest = row('Night Bus to Marfa');
    expect(newest).toHaveTextContent('Dolores Vance · KUTX');
    expect(newest).toHaveTextContent('Pending sync');
    expect(newest).toHaveTextContent(/Saved .*\d:\d\d/);
    expect(row('Hold the Light')).toHaveTextContent('In playlist');
    expect(row('Gold Hour')).toHaveTextContent('In playlist');
    expect(screen.getByText('3 saved')).toBeInTheDocument();
  });

  it('keeps the newest first', async () => {
    open();
    await settle();
    expect(rows().map((r) => within(r).getByRole('button', { name: /^Share/ }).ariaLabel)).toEqual([
      expect.stringMatching(/^Share Night Bus to Marfa by /),
      expect.stringMatching(/^Share Hold the Light by /),
      expect.stringMatching(/^Share Gold Hour by /),
    ]);
  });

  it('links a song to YouTube Music in a new tab that cannot reach back', async () => {
    open();
    await settle();
    const link = within(row('Hold the Light')).getByRole('link', { name: /in YouTube Music/ });
    expect(link).toHaveAttribute('href', 'https://music.youtube.com/watch?v=SAMPLE2');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(row('Night Bus to Marfa')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('never links an address that is not http or https', async () => {
    open(
      changed((items, set) => {
        const second = items[1];
        if (second) second.music_url = 'javascript:alert(1)';
        youtube(set, { playlist_url: 'javascript:alert(2)' });
      }),
    );
    await settle();
    expect(within(row('Hold the Light')).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open playlist' })).not.toBeInTheDocument();
    for (const a of screen.getAllByRole('link')) {
      expect(a.getAttribute('href')).not.toMatch(/^javascript:/i);
    }
  });

  it('says why a song did not reach the playlist', async () => {
    open(
      changed((items) => {
        const [first, second] = items;
        if (!first || !second) return;
        first.playlist_status = 'error';
        first.error = 'YouTube said: try again later';
        second.playlist_status = 'no_match';
        second.playlist_item_id = '';
      }),
    );
    await settle();
    expect(row('Night Bus to Marfa')).toHaveTextContent('Sync error');
    expect(row('Night Bus to Marfa')).toHaveTextContent(
      'YouTube said: try again later. It will be tried again at the next sync.',
    );
    expect(row('Hold the Light')).toHaveTextContent('No YouTube match');
  });

  it('has a playlist key when the playlist has an address', async () => {
    open(
      changed((_, set) => {
        youtube(set, { playlist_url: 'https://music.youtube.com/playlist?list=SAMPLE' });
      }),
    );
    await settle();
    const link = screen.getByRole('link', { name: 'Open playlist' });
    expect(link).toHaveAttribute('href', 'https://music.youtube.com/playlist?list=SAMPLE');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('saved: the Sync key', () => {
  it('says how many wait, then what the sync did, and the badges follow', async () => {
    const { server } = open();
    await settle();
    expect(panel()).toHaveTextContent('1 waiting to reach the playlist.');
    expect(syncKey()).toHaveTextContent('Sync pending (1)');
    fireEvent.click(syncKey());
    await waitFor(() => expect(syncKey()).toHaveTextContent('All synced'));
    expect(syncKey()).toHaveAttribute('aria-disabled', 'true');
    expect(said()).toHaveTextContent('Synced 1 song.');
    expect(row('Night Bus to Marfa')).toHaveTextContent('In playlist');
    expect(server.calls.filter((c) => c === 'POST /api/saved/sync')).toHaveLength(1);
  });

  it('is busy while the answer is on its way, and sends only once', async () => {
    const sent: string[] = [];
    openAnswering((method, path) => {
      if (method !== 'POST') return undefined;
      sent.push(path);
      return new Promise<Response>(() => {});
    });
    await settle();
    const key = syncKey();
    fireEvent.click(key);
    fireEvent.click(key);
    expect(key).toHaveTextContent('Syncing...');
    expect(key).toHaveAttribute('aria-disabled', 'true');
    expect(said()).toHaveTextContent('Syncing...');
    expect(sent).toEqual(['/api/saved/sync']);
  });

  it('counts no match, failed and remaining', async () => {
    openAnswering((method) =>
      method === 'POST'
        ? json({ ok: true, synced: 2, no_match: 1, failed: 1, remaining: 1 })
        : undefined,
    );
    await settle();
    fireEvent.click(syncKey());
    await waitFor(() =>
      expect(said()).toHaveTextContent(
        'Synced 2 songs. 1 with no YouTube match. 1 failed. 1 remaining.',
      ),
    );
  });

  it('says why a sync failed', async () => {
    openAnswering((method) =>
      method === 'POST' ? json({ ok: false, error: 'YouTube is over its limit' }) : undefined,
    );
    await settle();
    fireEvent.click(syncKey());
    await waitFor(() =>
      expect(said()).toHaveTextContent('Sync did not work: YouTube is over its limit'),
    );
    expect(syncKey()).toHaveAttribute('aria-disabled', 'false');
    expect(rows()).toHaveLength(3);
  });

  it('says so when the server cannot be reached', async () => {
    openAnswering((method) =>
      method === 'POST' ? Promise.reject(new TypeError('offline')) : undefined,
    );
    await settle();
    fireEvent.click(syncKey());
    await waitFor(() =>
      expect(said()).toHaveTextContent('Sync did not work. Your songs are still here.'),
    );
  });

  it("points to the server's set-up page when the connection went away meanwhile", async () => {
    let gone = false;
    const server = createSampleServer({ set: 'no-youtube' });
    openAnswering((method, path) => {
      if (method === 'POST') {
        gone = true;
        return json({ ok: false, needs_setup: true, error: 'Connect YouTube Music first' });
      }
      return gone && path === '/api/saved' ? server.fetch(path) : undefined;
    });
    await settle();
    fireEvent.click(syncKey());
    await waitFor(() => expect(panel()).toHaveTextContent('YouTube Music is not connected'));
    expect(said()).toHaveTextContent('Connect YouTube Music first.');
    expect(within(panel()).getByRole('link', { name: 'Set up YouTube Music' })).toHaveAttribute(
      'href',
      '/youtube/setup',
    );
  });

  it('leaves role="status" to the one toast', async () => {
    open();
    await settle();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('has no key to a set-up page while it is connected', async () => {
    open();
    await settle();
    expect(within(panel()).queryByRole('link', { name: /Settings|Set up|Reconnect/ })).toBeNull();
  });
});

describe('saved: without YouTube Music', () => {
  it('still lists the songs, with one line and a link to set it up', async () => {
    open('no-youtube');
    await settle();
    expect(rows()).toHaveLength(3);
    expect(panel()).toHaveTextContent('YouTube Music is not connected');
    expect(within(panel()).getByRole('link', { name: 'Set up YouTube Music' })).toHaveAttribute(
      'href',
      '/youtube/setup',
    );
    expect(within(panel()).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks to sign in again when the sign-in expired', async () => {
    open(
      changed((_, set) => {
        youtube(set, { connected: false, auth_expired: true });
      }),
    );
    await settle();
    expect(panel()).toHaveTextContent('YouTube sign-in expired');
    expect(within(panel()).getByRole('link', { name: 'Reconnect' })).toHaveAttribute(
      'href',
      '/youtube/setup',
    );
  });

  it('says why a song has no link, whatever its badge', async () => {
    open(
      changed((items, set) => {
        youtube(set, { connected: false, auth_expired: true });
        const waiting = items.find((item) => item.playlist_status !== 'added');
        Object.assign(waiting!, { video_id: '', url: '', music_url: '', link_hidden: true });
      }),
    );
    await settle();
    expect(panel()).toHaveTextContent('Links not checked for 30 days are hidden until then.');
  });

  it('says nothing of hidden links when none was left out', async () => {
    open(
      changed((_, set) => {
        youtube(set, { connected: false, auth_expired: true });
      }),
    );
    await settle();
    expect(panel()).not.toHaveTextContent('hidden');
  });

  it('says so while connected too', async () => {
    open(
      changed((items) => {
        Object.assign(items[0]!, { video_id: '', url: '', music_url: '', link_hidden: true });
      }),
    );
    await settle();
    expect(panel()).toHaveTextContent('Some links are hidden until YouTube can be asked');
  });
});

describe('saved: the address #/saved', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  const visit = async (set: 'house' | 'hosted') => {
    window.history.replaceState(null, '', '/#/saved');
    const { store } = createSampleStore({ set });
    render(
      <OnAirProvider store={store}>
        <Shell />
      </OnAirProvider>,
    );
    await settle();
  };

  it('leads to the deck on the public site, which has no saved songs', async () => {
    await visit('hosted');
    expect(screen.queryByRole('region', { name: 'Saved songs' })).toBeNull();
    expect(screen.getByRole('main', { name: 'Deck' })).toBeInTheDocument();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
  });

  it('opens Saved songs in the house', async () => {
    await visit('house');
    expect(screen.getByRole('region', { name: 'Saved songs' })).toBeInTheDocument();
  });
});

describe('saved: on a hosted site', () => {
  it('has no set-up page to send anybody to', async () => {
    const set = sampleSet('hosted');
    youtube(set, { connected: false, auth_expired: true });
    open(set);
    await settle();
    expect(panel()).toHaveTextContent('YouTube sign-in expired');
    expect(within(panel()).queryByRole('link', { name: 'Reconnect' })).toBeNull();
  });
});

describe('saved: empty, loading and failed', () => {
  it('says how to save a song when the list is empty', async () => {
    open(
      changed((items, set) => {
        items.length = 0;
        set.saved.pending = 0;
      }),
    );
    await settle();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByText(/No saved songs yet\. Tap Save/)).toBeInTheDocument();
    expect(panel()).toHaveTextContent('Nothing to sync yet.');
    expect(syncKey()).toHaveAttribute('aria-disabled', 'true');
  });

  it('says it is loading before the first answer', () => {
    openAnswering(() => new Promise<Response>(() => {}), { seeded: false });
    expect(screen.getByText('Loading saved songs...')).toHaveAttribute('aria-live', 'polite');
  });

  it('says it could not load, and tries again', async () => {
    let down = true;
    openAnswering(
      (_, path) =>
        down && path === '/api/saved' ? Promise.reject(new TypeError('offline')) : undefined,
      { seeded: false },
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not load saved songs.');
    expect(alert).toHaveTextContent('Dashboard server not reachable');
    down = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows()).toHaveLength(3));
  });

  it('sends one request however often Try again is pressed while it is trying', async () => {
    let down = true;
    let asks = 0;
    openAnswering(
      (_, path) => {
        if (path !== '/api/saved') return undefined;
        if (down) return Promise.reject(new TypeError('offline'));
        asks++;
        return new Promise<Response>(() => {});
      },
      { seeded: false },
    );
    const key = within(await screen.findByRole('alert')).getByRole('button');
    await settle();
    down = false;
    fireEvent.click(key);
    expect(key).toHaveTextContent('Trying...');
    fireEvent.click(key);
    expect(asks).toBe(1);
  });

  it('keeps the list when a reload fails, and says it may be old', async () => {
    openAnswering((_, path) =>
      path === '/api/saved' ? Promise.reject(new TypeError('offline')) : undefined,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('This list may be old.');
    expect(rows()).toHaveLength(3);
  });
});

describe('saved: sharing', () => {
  it('makes a link and copies it, and says so on the row', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText }, share: undefined });
    const { server } = open();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /^Share Hold the Light/ }));
    await waitFor(() => expect(row('Hold the Light')).toHaveTextContent('link copied'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Hold the Light'));
    expect(server.calls).toContain('POST /api/share');
  });

  it('says it for a moment, and longer when it is copied again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('isSecureContext', true);
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText }, share: undefined });
    open();
    await settle();
    const share = () =>
      fireEvent.click(screen.getByRole('button', { name: /^Share Hold the Light/ }));
    // In steps: what React does with an answer waits for the end of each `act`.
    const pass = async (ms: number) => {
      for (let t = 0; t < ms; t += 100)
        await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
    };
    share();
    await pass(COPIED_MS - 500);
    share();
    await pass(COPIED_MS - 500);
    expect(row('Hold the Light')).toHaveTextContent('link copied');
    await pass(700);
    expect(row('Hold the Light')).not.toHaveTextContent('link copied');
  });

  it('shows the message to copy by hand when nothing can share or copy', async () => {
    open();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /^Share Gold Hour/ }));
    const box = await screen.findByRole('textbox', { name: 'Share message' });
    expect((box as HTMLTextAreaElement).value).toContain('Gold Hour');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('saved: nothing here removes a song', () => {
  it('has no remove control, and no press shrinks the list or asks the server to', async () => {
    const { server, store } = open(
      changed((_, set) => {
        youtube(set, { playlist_url: 'https://music.youtube.com/playlist?list=SAMPLE' });
      }),
    );
    await settle();
    const before = server.state.saved.items.map((i) => i.id);
    for (const el of [...screen.queryAllByRole('button'), ...screen.queryAllByRole('link')]) {
      expect(el.getAttribute('aria-label') ?? el.textContent).not.toMatch(
        /remove|delete|unsave|forget|clear/i,
      );
    }
    for (const button of screen.getAllByRole('button')) {
      fireEvent.click(button);
      await settle();
    }
    expect(rows()).toHaveLength(3);
    expect(store.getSnapshot().saved.data?.items.map((i) => i.id)).toEqual(before);
    const writes = server.calls.filter((c) => !c.startsWith('GET '));
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.filter((c) => !['POST /api/saved/sync', 'POST /api/share'].includes(c))).toEqual(
      [],
    );
  });
});

describe('saved: the words', () => {
  it('has a badge for every state', () => {
    const of = (playlist_status: string, playlist_item_id = '') =>
      badgeFor({ playlist_status, playlist_item_id }).label;
    expect(of('added')).toBe('In playlist');
    expect(of('synced')).toBe('In playlist');
    expect(of('in_playlist')).toBe('In playlist');
    expect(of('pending', 'item1')).toBe('In playlist');
    expect(of('pending')).toBe('Pending sync');
    expect(of('')).toBe('Pending sync');
    expect(of('error')).toBe('Sync error');
    expect(of('no_match')).toBe('No YouTube match');
    expect(of('not_found')).toBe('No YouTube match');
  });

  it('builds a link from the video when there is no address, and refuses unsafe ones', () => {
    expect(songLink({ music_url: '', video_id: 'a b' })).toBe(
      'https://music.youtube.com/watch?v=a%20b',
    );
    expect(songLink({ music_url: '', video_id: '' })).toBeNull();
    expect(songLink({ music_url: 'data:text/html,x', video_id: 'abc' })).toBeNull();
  });

  it('names the day', () => {
    const now = new Date(2026, 11, 21, 15, 0);
    const at = (d: Date) => savedDay(d.getTime() / 1000, now, 'en-US');
    expect(at(new Date(2026, 11, 21, 0, 5))).toBe('Today');
    expect(at(new Date(2026, 11, 19, 12))).toBe('Sat');
    expect(at(new Date(2026, 11, 5, 12))).toBe('Dec 5');
    expect(savedDay(0, now)).toBe('');
  });

  it('says what a sync did', () => {
    expect(syncWords({ ok: true, synced: 1, remaining: 0 })).toBe('Synced 1 song.');
    expect(syncWords({ ok: true, synced: 0, failed: 0, no_match: 0, remaining: 0 })).toBe(
      'Everything is synced.',
    );
    expect(syncWords({ ok: true, synced: 0, no_match: 2, remaining: 0 })).toBe(
      'Nothing new synced. 2 with no YouTube match.',
    );
    expect(syncWords({ ok: false })).toBe('Sync did not work: no reason given');
    expect(syncWords(null)).toBe('Sync did not work. Your songs are still here.');
  });

  it('says what waits, and why a song failed', () => {
    expect(waitingWords(2, 5)).toBe('2 waiting to reach the playlist.');
    expect(waitingWords(0, 5)).toBe('Everything is synced.');
    expect(waitingWords(0, 0)).toBe('Nothing to sync yet.');
    expect(errorWords('Quota used up.', true)).toBe(
      'Quota used up. It will be tried again at the next sync.',
    );
    expect(errorWords('', true)).toBe('It will be tried again at the next sync.');
    expect(errorWords('Signed out', false)).toBe('Signed out.');
  });
});
